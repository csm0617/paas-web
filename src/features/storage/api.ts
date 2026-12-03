import { api } from '@/shared/api/http'

/**
 * 集群存储接口（只读）。
 *
 * <p>卷与声明分开查：排查「卷为什么没绑上」看卷，
 * 排查「这个 PVC 能不能删」看声明（它带 usedBy）。</p>
 */

export interface VolumeView {
  name: string
  capacity: string | null
  storageClass: string | null
  accessModes: string[]
  reclaimPolicy: string | null
  status: string | null
  claimNamespace: string | null
  claimName: string | null
  createdAt: string | null
}

export interface ClaimView {
  name: string
  namespace: string
  capacity: string | null
  storageClass: string | null
  accessModes: string[]
  status: string | null
  volumeName: string | null
  usedBy: string[]
  createdAt: string | null
}

export const storageApi = {
  volumes: () => api.get<VolumeView[]>('/cluster/storage/volumes'),
  claims: () => api.get<ClaimView[]>('/cluster/storage/claims'),
}
