import { createApp } from './app';

const port = Number(process.env.PORT ?? 4000);
const server = createApp().listen(port, () => {
  console.log(`sample-upstream listening on :${port}`);
});

// Finish in-flight requests before exiting when Docker stops the container.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
