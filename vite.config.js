import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 版权横幅：terser 只保留以 /*! 开头的注释，这段声明会留在每个 JS 产物顶部。
// 它属于权利声明与取证线索，不是技术加密——即便产物被复制，署名与禁止条款仍随文件走。
const COPYRIGHT = '/*! 嘉州文脉·乐山乡土文化智能数字地图平台 | Copyright (c) 2026 嘉州文脉项目组. All rights reserved. | 未经书面授权不得复制、反编译、二次分发或商业使用。 */'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // sourcemap 会把完整源码、目录结构和变量名一并交给访客，公网构建必须关闭
    sourcemap: false,
    // terser 相比默认 esbuild 做更深的标识符破坏与多轮压缩，抬高还原成本。
    // 注意：这是「抬高门槛」不是加密，任何前端代码都能被还原，详见 docs/代码保护措施-2026-11-06.md
    minify: 'terser',
    terserOptions: {
      compress: {
        passes: 3,
        drop_debugger: true,
        // 清除调试输出，保留 warn / error 便于线上排障
        pure_funcs: ['console.log', 'console.debug', 'console.info'],
      },
      mangle: { toplevel: true },
      // 保留 /*! 版权横幅与第三方 @license 声明（MIT 等许可要求随分发保留），其余注释移除
      format: { comments: /^!|@license|@preserve|copyright/i },
    },
    rollupOptions: {
      output: { banner: COPYRIGHT },
    },
  },
})
