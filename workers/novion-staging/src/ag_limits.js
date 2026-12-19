// Split out of agent.js. Behaviour unchanged.
import { run } from "./db.js";

const MAX_STEPS = 10;          // plain chat turns

const TASK_STEPS = 22;         // turns that run a work plan

const RESEARCH_STEPS = 14;

const MAX_ROUNDS = 3;          // execute -> verify rounds per message

export const MAX_TOOLS = 48;

export const TOOL_CLIP = 12000;       // tool output kept in context

export const CTX_SOFT = 95000;        // chars of messages before old tool output gets compacted

export const GRACE_MS = 22000;        // keep working this long after the phone/browser disconnects

export const OUT_TOKENS = 12000;

export const WORKING = "\n\n_…working in the background. You can close the app or lock your phone; I'll keep going until it's done or you tap Stop._";

export const CHUNK_CALLS = 8;   // model calls per request

const MOVE_BUDGET = 60;  // tool actions per user message before Novion wraps up

const MAX_EXTENSIONS = 5; // times a finished plan can extend itself with follow-up tasks

export const MAX_CHUNKS = 70;   // hand-offs per user message

export const DEADMAN_MS = 150000; // if a slice dies silently, the cron trigger resumes it after this long
