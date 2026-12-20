import { getServerlessApp } from '../server/src/serverless.js';

export default function handler(req, res) {
  const app = getServerlessApp();
  return app(req, res);
}
