import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import 'monaco-editor/esm/vs/basic-languages/dockerfile/dockerfile.contribution'
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { useTheme } from '@/stores/theme'

loader.config({ monaco })

// 与 LogViewer/YamlEditor 共用 worker；已有配置时不覆盖
if (!self.MonacoEnvironment?.getWorker) {
  self.MonacoEnvironment = {
    getWorker: () => new editorWorker(),
  }
}

/** Dockerfile 编辑器：Monaco 自带 dockerfile 语法高亮、行号与括号匹配 */
export function DockerfileEditor({
  value,
  onChange,
  height = 320,
}: {
  value: string
  onChange: (value: string) => void
  height?: number | string
}) {
  const { mode } = useTheme()
  return (
    <Editor
      height={height}
      language="dockerfile"
      value={value}
      theme={mode === 'dark' ? 'vs-dark' : 'vs'}
      onChange={(next) => onChange(next ?? '')}
      options={{
        fontSize: 12,
        lineNumbers: 'on',
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        automaticLayout: true,
        tabSize: 2,
        padding: { top: 8, bottom: 8 },
        renderLineHighlight: 'line',
      }}
    />
  )
}
