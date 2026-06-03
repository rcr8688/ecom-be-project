// Helpers that build the NestJS RMQ transport options for both ends of a queue:
//   - buildConsumerOptions(): passed to NestFactory.createMicroservice in a
//     service's main.ts so it LISTENS on its queue.
//   - buildClientOptions(): passed to ClientsModule.register so a producer can
//     SEND/EMIT to a target queue.
// Keeping them together guarantees both ends agree on durability/ack settings.
import { RmqOptions, Transport } from '@nestjs/microservices';

export function buildConsumerOptions(url: string, queue: string): RmqOptions {
  return {
    transport: Transport.RMQ,
    options: {
      urls: [url],
      queue,
      // durable queue survives broker restarts; messages persist
      queueOptions: { durable: true },
      // manual ack so a crash mid-handler re-queues the message instead of losing it
      noAck: false,
      // process one message at a time per consumer (fair dispatch)
      prefetchCount: 1,
    },
  };
}

export function buildClientOptions(url: string, queue: string): RmqOptions {
  return {
    transport: Transport.RMQ,
    options: {
      urls: [url],
      queue,
      queueOptions: { durable: true },
      // don't wait for the broker to confirm publishes on every send (throughput);
      // set true if you need publisher confirms.
      persistent: true,
    },
  };
}
