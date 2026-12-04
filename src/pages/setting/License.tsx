import { useQuery } from '@tanstack/react-query'
import { Calendar, Pencil, Tag } from 'lucide-react'
import { api } from '@/lib/api'

interface VersionInfo {
  tag: string
  systemVersion: string
  releaseTime: string
  kubernetes: string
  etcd: string
  docker: string
}

const CLOUD_SYSTEMS = [
  '容器PaaS平台',
  '持续集成平台',
  '集群监控中心',
  '用户管理中心',
  '角色管理中心',
  '应用管理中心',
  '配置管理中心',
  '数据管理中心',
  '服务注册中心',
  '授权管理中心',
  '文件存储中心',
]

export default function LicensePage() {
  const versionQuery = useQuery({
    queryKey: ['version-info'],
    queryFn: () => api.get<VersionInfo>('/v1/pub/versionInfo'),
  })

  const version = versionQuery.data
  const systemVersion = version?.systemVersion || '--'
  const releaseTime = version?.releaseTime || '--'

  const cloudRows = CLOUD_SYSTEMS.map((name) => ({ name, version: systemVersion, releaseTime }))
  const baseRows = [
    { name: 'Kubernetes', version: version?.kubernetes || '--' },
    { name: 'Etcd', version: version?.etcd || '--' },
    { name: 'Docker', version: version?.docker || '--' },
  ]

  return (
    <div className="px-2.5">
      <div className="mb-3 flex items-center border-b border-line pb-2">
        <h1 className="flex items-center gap-2 text-[16px] font-medium text-ink">
          <span className="h-4 w-[3px] rounded-[1px] bg-signal" />
          平台版本
        </h1>
      </div>

      <div className="px-6">
        <section>
        <div className="mb-2 flex items-center gap-3">
          <span className="text-[14px] text-ink-3">云平台版本</span>
          <span className="truncate text-[14px] text-ink-3">{version?.tag || '--'}</span>
        </div>
        <div className="border border-line">
          <table className="w-full table-fixed border-collapse text-[14px]">
            <colgroup>
              <col style={{ width: '41.6667%' }} />
              <col style={{ width: '33.3333%' }} />
              <col style={{ width: '25%' }} />
            </colgroup>
            <thead>
              <tr className="bg-[#14293e] text-ink-3">
                <th className="h-[30px] px-3 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag size={13} className="text-mute" />
                    系统名称
                  </span>
                </th>
                <th className="h-[30px] px-3 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil size={13} className="text-mute" />
                    版本
                  </span>
                </th>
                <th className="h-[30px] px-3 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-mute" />
                    发布时间
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {cloudRows.map((row) => (
                <tr key={row.name} className="border-t border-line">
                  <td className="h-[50px] px-3 text-ink">{row.name}</td>
                  <td className="h-[50px] px-3 text-ink">{row.version}</td>
                  <td className="h-[50px] px-3 text-ink">{row.releaseTime}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-4">
        <div className="mb-2 text-[14px] text-ink-3">基础系统版本</div>
        <div className="border border-line">
          <table className="w-full table-fixed border-collapse text-[14px]">
            <colgroup>
              <col style={{ width: '41.6667%' }} />
              <col style={{ width: '33.3333%' }} />
              <col style={{ width: '25%' }} />
            </colgroup>
            <thead>
              <tr className="bg-[#14293e] text-ink-3">
                <th className="h-[30px] px-3 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag size={13} className="text-mute" />
                    系统名称
                  </span>
                </th>
                <th className="h-[30px] px-3 text-left font-normal">
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil size={13} className="text-mute" />
                    版本
                  </span>
                </th>
                <th className="h-[30px] px-3 text-left font-normal" />
              </tr>
            </thead>
            <tbody>
              {baseRows.map((row) => (
                <tr key={row.name} className="border-t border-line">
                  <td className="h-[50px] px-3 text-ink">{row.name}</td>
                  <td className="h-[50px] px-3 text-ink">{row.version}</td>
                  <td className="h-[50px] px-3" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </div>
  )
}
