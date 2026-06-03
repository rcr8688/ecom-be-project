// Side-effect module: starts OpenTelemetry before anything else. main.ts imports
// this FIRST so the SDK patches express/http/amqplib/mongodb at require time.
import { startTracing } from '@app/observability';
startTracing('gateway');
