import { env } from "../config/env.js";

export function getIdentity() {
    return {
        agentId: process.env.AGENT_UID,
        status: "active"
    };
}
