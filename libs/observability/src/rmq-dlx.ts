// Dead-letter + retry topology for RabbitMQ consumers.
//
// Per consuming queue Q we create:
//   Q             main queue; dead-letters (on nack-without-requeue) to Q.dlx
//   Q.dlx         fanout exchange for poison messages
//   Q.dlq         terminal queue bound to Q.dlx — inspect/replay failures here
//   Q.retry       holds messages for a per-message TTL, then dead-letters BACK to
//                 Q (default exchange, routing key = Q) for another attempt
//
// On a failure the consumer republishes to Q.retry with an incremented attempt
// header and an exponential `expiration`; once attempts are exhausted it nacks so
// the message lands in Q.dlq instead of looping forever.
import { Logger } from '@nestjs/common';
import { RmqContext, RmqOptions, Transport } from '@nestjs/microservices';
import * as amqp from 'amqplib';
import { MessageMetrics } from './metrics';

export function dlxNames(queue: string) {
  return { dlx: `${queue}.dlx`, dlq: `${queue}.dlq`, retry: `${queue}.retry` };
}

// Consumer options that wire the main queue to its dead-letter exchange.
export function buildConsumerOptionsWithDlx(url: string, queue: string): RmqOptions {
  const { dlx } = dlxNames(queue);
  return {
    transport: Transport.RMQ,
    options: {
      urls: [url],
      queue,
      noAck: false,
      prefetchCount: 1,
      queueOptions: {
        durable: true,
        arguments: { 'x-dead-letter-exchange': dlx },
      },
    },
  };
}

// Declare the dlx/dlq/retry topology once at startup (idempotent).
export async function assertRmqTopology(url: string, queue: string): Promise<void> {
  const { dlx, dlq, retry } = dlxNames(queue);
  const connection = await amqp.connect(url);
  const channel = await connection.createChannel();
  try {
    await channel.assertExchange(dlx, 'fanout', { durable: true });
    await channel.assertQueue(dlq, { durable: true });
    await channel.bindQueue(dlq, dlx, '');
    await channel.assertQueue(retry, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',          // default exchange
        'x-dead-letter-routing-key': queue,    // → back to the main queue
      },
    });
  } finally {
    await channel.close();
    await connection.close();
  }
}

export interface RetryOptions {
  queue: string;
  maxAttempts?: number;
  baseBackoffMs?: number;
  logger?: Logger;
}

// Wrap an @EventPattern handler body with ack-on-success / retry-or-dead-letter.
export async function consumeWithRetry(
  ctx: RmqContext,
  work: () => Promise<void>,
  opts: RetryOptions,
): Promise<void> {
  const channel = ctx.getChannelRef();
  const message = ctx.getMessage();
  const { queue, maxAttempts = 3, baseBackoffMs = 2000, logger } = opts;
  const { retry } = dlxNames(queue);

  const pattern = String(message.properties?.headers?.['x-pattern'] ?? 'event');
  try {
    await work();
    channel.ack(message);
    MessageMetrics.consumed({ queue, pattern });
  } catch (err) {
    MessageMetrics.failed({ queue, pattern });
    const attempt = Number(message.properties?.headers?.['x-attempt'] ?? 0);
    if (attempt < maxAttempts) {
      const delay = baseBackoffMs * Math.pow(2, attempt); // 2s, 4s, 8s, ...
      channel.sendToQueue(retry, message.content, {
        persistent: true,
        expiration: String(delay),
        headers: { ...(message.properties?.headers ?? {}), 'x-attempt': attempt + 1 },
      });
      channel.ack(message);
      MessageMetrics.retried({ queue, pattern });
      logger?.warn(`Handler failed; scheduled retry ${attempt + 1}/${maxAttempts} in ${delay}ms — ${(err as Error)?.message}`);
    } else {
      channel.nack(message, false, false); // → Q.dlx → Q.dlq
      MessageMetrics.deadLettered({ queue, pattern });
      logger?.error(`Handler failed after ${maxAttempts} attempts; dead-lettered — ${(err as Error)?.message}`);
    }
  }
}
