import { useMutation } from '@tanstack/react-query'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertCircle } from 'lucide-react'
import SparkMD5 from 'spark-md5'
import { useEffect, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { Button, Field, FormRow, Modal } from '@/components/ui'

/* 平台密码校验使用固定盐值 + MD5，与旧站 /v1/pub/check/password 契约保持一致。 */
const PASSWORD_SALT = 'jgb159357'

export interface PasswordPromptProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  onCancel?: () => void
  title?: string
  description?: string
  type?: number
  /** 厂商风格：无标题栏，警示图标 + 标题 + 密码输入 + 居中按钮 */
  plain?: boolean
  okText?: string
  passwordLabel?: string
  passwordPlaceholder?: string
}

export function PasswordPrompt({
  open,
  onOpenChange,
  onSuccess,
  onCancel,
  title = '验证管理员密码',
  description = '该操作涉及敏感数据，需验证管理员密码后执行。',
  type = 1,
  plain,
  okText = '验证并执行',
  passwordLabel = '管理员密码',
  passwordPlaceholder,
}: PasswordPromptProps) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  function close() {
    onOpenChange(false)
    onCancel?.()
  }

  useEffect(() => {
    if (open) {
      setValue('')
      setError(null)
    }
  }, [open])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!value.trim()) throw new Error('请输入密码')
      const hash = SparkMD5.hash(`${value}${PASSWORD_SALT}`).toUpperCase()
      const ok = await api.post<boolean>('/v1/pub/check/password', undefined, { type, password: hash })
      if (!ok) throw new Error('密码不正确')
    },
    onSuccess: () => {
      onSuccess()
    },
    onError: (err) => setError(errorMessage(err)),
  })

  if (plain) {
    return (
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) close()
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[70] bg-black/55" />
          <Dialog.Content className="dialog-content fixed left-1/2 top-1/2 z-[71] w-[calc(100vw-32px)] max-w-[420px] -translate-x-1/2 -translate-y-1/2 rounded border border-line bg-paper-2 px-5 py-4 shadow-[0_18px_48px_rgba(0,0,0,0.55)] outline-none">
            <Dialog.Title className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <AlertCircle size={18} className="flex-none text-warn" />
              {title}
            </Dialog.Title>
            {description && (
              <Dialog.Description className="mt-2 text-[14px] leading-relaxed text-ink-3">
                {description}
              </Dialog.Description>
            )}
            <div className="mt-4">
              <FormRow label={passwordLabel} required>
                <input
                  type="password"
                  className="field h-8"
                  placeholder={passwordPlaceholder || '请输入密码'}
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value)
                    setError(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') mutation.mutate()
                  }}
                  autoFocus
                />
              </FormRow>
              {error && <div className="mt-1 text-[14px] text-[#ff5c5c]">{error}</div>}
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <Button size="sm" onClick={close}>
                取消
              </Button>
              <Button size="sm" variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>
                {okText}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
      kicker="SECURITY / PASSWORD"
      title={title}
      description={description}
      width={420}
      footer={
        <>
          <Button size="sm" onClick={close}>
            取消
          </Button>
          <Button size="sm" variant="signal" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            验证并执行
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <Field label="管理员密码" required>
          <input
            type="password"
            className="field h-9 font-mono text-[12px]"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') mutation.mutate()
            }}
            autoFocus
          />
        </Field>
        {error && <div className="text-[12px] text-signal">{error}</div>}
        <div className="mono text-[12px] leading-relaxed tracking-wider text-mute">
          密码经 MD5 加盐摘要后发送，不会以明文传输。
        </div>
      </div>
    </Modal>
  )
}
