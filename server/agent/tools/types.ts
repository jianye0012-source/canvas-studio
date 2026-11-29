/** A tool as the agent and MCP clients see it; `relay` tools are run by the canvas page, the others by `handler` here. */
export interface ToolDef {
  description: string
  inputSchema: Record<string, unknown>
  relay?: { timeoutS?: number; approval?: '' | 'review' | 'tool' | 'batch' }
  handler?: (args: Record<string, any>, ctx: ToolCtx) => Promise<unknown>
  /** shows a card in an agent chat; an external MCP client has no chat */
  needsChat?: boolean
}

/** Who calls a tool: an agent turn of a chat, or an external MCP client on a project. */
export interface ToolCtx {
  project: string
  chatId: string
  client: string
  /** the turn's assistant message, for cards and notices */
  turn?: { messageId: string; blocks: Record<string, any>[]; notice(block: Record<string, any>): void; ask(spec: Record<string, any>, timeoutMs?: number): Promise<import('../asks').AskOutcome> }
  signal?: AbortSignal
  /** the chat asks before generating */
  askMode?: boolean
  /** the user chose "always": the chat stops asking */
  setAuto?: () => void
}

export interface ToolResult { text: string; images: { data: string; mime: string }[]; isError: boolean }
