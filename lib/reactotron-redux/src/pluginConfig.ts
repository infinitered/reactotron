export interface PluginConfig {
  restoreActionType?: string
  onBackup?: (state: any) => any
  onRestore?: (restoringState: any, reduxState: any) => any
  except?: (string | ((actionType: string) => boolean) | RegExp)[]
  isActionImportant?: (action: any) => boolean
}
