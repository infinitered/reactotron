export interface CustomCommandRegisterPayload {
  id: number
  command: string
  title?: string
  description?: string
  args?: Array<{
    name: string
    type: string
    placeholder?: string
    sensitive?: boolean
  }>
}

export interface CustomCommandUnregisterPayload {
  id: number
  command: string
}
