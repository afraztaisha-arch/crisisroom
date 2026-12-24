/* Runs the AI model off the main page, so buttons and clocks stay smooth while it thinks. */
import { WebWorkerMLCEngineHandler } from "./webllm.min.js";
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (message) => handler.onmessage(message);
