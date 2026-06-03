// Custom OpenTelemetry metrics for the message layer. Exported via the OTLP
// metric reader (see tracing.ts) → collector → Prometheus. HTTP/runtime metrics
// come for free from the auto-instrumentations; these add domain visibility into
// queue processing success/failure/retry rates per pattern.
import { metrics } from '@opentelemetry/api';

const meter = metrics.getMeter('ecom.messaging');

const consumed = meter.createCounter('messaging_consumed_total', {
  description: 'RMQ messages successfully processed',
});
const failed = meter.createCounter('messaging_failed_total', {
  description: 'RMQ message handlers that threw (before retry/DLQ decision)',
});
const retried = meter.createCounter('messaging_retried_total', {
  description: 'RMQ messages rescheduled for retry',
});
const deadLettered = meter.createCounter('messaging_dead_lettered_total', {
  description: 'RMQ messages sent to the dead-letter queue after exhausting retries',
});

export type MetricAttrs = Record<string, string>;

export const MessageMetrics = {
  consumed: (attrs: MetricAttrs = {}) => consumed.add(1, attrs),
  failed: (attrs: MetricAttrs = {}) => failed.add(1, attrs),
  retried: (attrs: MetricAttrs = {}) => retried.add(1, attrs),
  deadLettered: (attrs: MetricAttrs = {}) => deadLettered.add(1, attrs),
};
