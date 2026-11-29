// Vercel serverless entry: the same Express app as Docker, API routes only (static files come from dist/).
import { createApp } from '../server/index.js';

export default createApp(process.env);
