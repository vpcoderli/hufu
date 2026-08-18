import { createServer } from 'node:http';

export const server = createServer((request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{"status":"ok"}');
    return;
  }

  response.writeHead(404);
  response.end();
});

if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(3000);
}
