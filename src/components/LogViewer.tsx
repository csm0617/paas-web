import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { useEffect, useRef } from 'react'

loader.config({ monaco })

// 仅在未配置 worker 时兜底，避免覆盖 YamlEditor 的 yaml worker
if (!self.MonacoEnvironment?.getWorker) {
  self.MonacoEnvironment = {
    getWorker: () => new editorWorker(),
  }
}

/** 只读日志查看器：行号、缩略图、自动定位到最新日志（对齐厂商） */
export function LogViewer({ value, height = 600 }: { value: string; height?: number }) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)

  function scrollToBottom() {
    const editor = editorRef.current
    if (!editor) return
    editor.setScrollTop(editor.getScrollHeight())
  }

  useEffect(() => {
    scrollToBottom()
  }, [value])

  return (
    <Editor
      height={height}
      defaultLanguage="plaintext"
      value={value}
      theme="vs-dark"
      onMount={(editor) => {
        editorRef.current = editor
        editor.setScrollTop(editor.getScrollHeight())
      }}
      options={{
        readOnly: true,
        fontSize: 12,
        lineNumbers: 'on',
        minimap: { enabled: true },
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        automaticLayout: true,
        renderLineHighlight: 'none',
      }}
    />
  )
}

export default LogViewer
