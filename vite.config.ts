import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/**
 * Vite 配置。
 *
 * <p>代理规则与后端路径一一对应：
 * <ul>
 *   <li>{@code /lyra-cloud} → REST 接口；</li>
 *   <li>{@code /lyra-cloud/ws} → SockJS 握手，需要开启 ws；</li>
 *   <li>{@code /file-service} → 文件服务独立端口。</li>
 * </ul>
 * 三者分开配置，避免把 WebSocket 与普通请求混在同一条规则里导致握手失败。</p>
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://127.0.0.1:8080'
  const fileTarget = env.VITE_FILE_PROXY_TARGET || 'http://127.0.0.1:19527'

  return {
    plugins: [react(), tailwindcss()],
    // 独立缓存目录：避免与旧配置留下的 node_modules/.vite 冲突，
    // 也避免启动时对旧缓存做批量删除。
    cacheDir: '.vite-cache',
    define: {
      global: 'globalThis',
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      host: '0.0.0.0',
      proxy: {
        '/lyra-cloud': {
          target,
          changeOrigin: true,
          secure: false,
          ws: true,
        },
        '/file-service': {
          target: fileTarget,
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/file-service/, ''),
        },
      },
    },
    preview: {
      proxy: {
        '/lyra-cloud': {
          target,
          changeOrigin: true,
          secure: false,
          ws: true,
        },
        '/file-service': {
          target: fileTarget,
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/file-service/, ''),
        },
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
    },
  }
})
