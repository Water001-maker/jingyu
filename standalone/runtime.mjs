import { AsyncLocalStorage } from "node:async_hooks"

// The application uses the same request-scoped identity API as the Sites build.
// The standalone server never accepts identity information from request headers.
export const env = {}
const identity = new AsyncLocalStorage()
export const getChatGPTUser = async () => identity.getStore() ?? null
export const asOwner = fn => identity.run({ userId: "standalone:owner" }, fn)
