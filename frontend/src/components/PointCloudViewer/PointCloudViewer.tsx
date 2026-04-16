/**
 * 简化版点云预览组件
 * 仅支持主视图预览，无标注、无画框、无工具
 */

import { useRef, useEffect, memo, useState, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PCDLoader } from 'three/examples/jsm/loaders/PCDLoader.js'

// 辅助函数：根据强度生成颜色（增强对比度）
// 对于地面激光雷达点云，强度分布通常集中在低值区域
function _generateColorsFromHeight(positions: Float32Array, colors: Float32Array, intensities?: Float32Array) {
  // 如果有强度数据，优先使用强度着色
  if (intensities && intensities.length > 0) {
    // 计算强度直方图，找到有效的强度范围
    const sortedIntensities = [...intensities].sort((a, b) => a - b)
    const p2Index = Math.floor(sortedIntensities.length * 0.02)
    const p98Index = Math.floor(sortedIntensities.length * 0.98)
    const p2Intensity = sortedIntensities[p2Index] || 0.001
    const p98Intensity = sortedIntensities[p98Index] || 1

    console.log('[PointCloudViewer] Intensity percentiles (2%-98%):', {
      p2: p2Intensity,
      p98: p98Intensity,
      effectiveRange: p98Intensity - p2Intensity
    })

    // 检查是否有极端离群值（最大值远大于 P98）
    const maxIntensity = sortedIntensities[sortedIntensities.length - 1]
    const hasOutliers = maxIntensity > p98Intensity * 10

    console.log('[PointCloudViewer] Outlier check:', { maxIntensity, hasOutliers })

    // 使用强度着色（彩虹色）
    // 注意：intensities 数组长度是 positions/3，每个点对应一个强度值
    for (let i = 0; i < positions.length; i += 3) {
      const pointIndex = i / 3  // 点的索引 = 位置索引 / 3
      let intensity = intensities[pointIndex] || 0

      let normalizedIntensity: number
      if (hasOutliers) {
        // 有离群值时使用对数刻度
        const logP2 = Math.log(p2Intensity + 1)
        const logP98 = Math.log(p98Intensity + 1)
        const logIntensity = Math.log(intensity + 1)
        normalizedIntensity = (logIntensity - logP2) / (logP98 - logP2 || 1)
      } else {
        // 用 p2-p98 范围归一化，增强对比度
        normalizedIntensity = (intensity - p2Intensity) / (p98Intensity - p2Intensity || 1)
      }
      normalizedIntensity = Math.max(0, Math.min(1, normalizedIntensity))

      // HSV 彩虹色映射（蓝 - 绿 - 黄 - 红）
      const hue = (1 - normalizedIntensity) * 240
      const h = hue / 360
      const s = 1.0
      const v = 1.0

      // HSV to RGB
      const i_floor = Math.floor(h * 6)
      const f = h * 6 - i_floor
      const p = v * (1 - s)
      const q = v * (1 - f * s)
      const t = v * (1 - (1 - f) * s)

      let r = v, g = t, b = p
      switch (i_floor % 6) {
        case 0: r = v; g = t; b = p; break
        case 1: r = q; g = v; b = p; break
        case 2: r = p; g = v; b = t; break
        case 3: r = p; g = q; b = v; break
        case 4: r = t; g = p; b = v; break
        case 5: r = v; g = p; b = q; break
      }

      colors[i] = r
      colors[i + 1] = g
      colors[i + 2] = b
    }
    console.log('[PointCloudViewer] Colors generated using intensity with contrast enhancement')
    return
  }

  // 备用方案：径向距离着色
  let minDist = Infinity
  let maxDist = -Infinity
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]
    const y = positions[i + 1]
    const dist = Math.sqrt(x * x + y * y)
    if (dist < minDist) minDist = dist
    if (dist > maxDist) maxDist = dist
  }
  const distRange = maxDist - minDist || 1
  console.log('[PointCloudViewer] Radial distance range:', { minDist, maxDist, distRange })

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]
    const y = positions[i + 1]
    const dist = Math.sqrt(x * x + y * y)
    const normalizedDist = (dist - minDist) / distRange
    const clampedDist = Math.max(0, Math.min(1, normalizedDist))
    colors[i] = 0.3 + clampedDist * 0.7
    colors[i + 1] = 0.8 - clampedDist * 0.3
    colors[i + 2] = 0.5
  }
  console.log('[PointCloudViewer] Colors generated using radial distance (fallback)')
}

interface PointCloudViewerProps {
  pcdUrl: string  // PCD 文件的 URL
  onError?: (error: Error) => void
  isFullscreen?: boolean  // 是否全屏模式
  onFullscreenChange?: (isFullscreen: boolean) => void  // 全屏状态变化回调
}

export const PointCloudViewer = memo<PointCloudViewerProps>(({ pcdUrl, onError, isFullscreen = false, onFullscreenChange }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.Camera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const pointsRef = useRef<THREE.Points | null>(null)
  const axesHelperRef = useRef<THREE.AxesHelper | null>(null)  // 坐标轴辅助器
  const [fullscreen, setFullscreen] = useState(isFullscreen)

  // 切换全屏模式
  const toggleFullscreen = useCallback(() => {
    const newFullscreen = !fullscreen
    setFullscreen(newFullscreen)
    onFullscreenChange?.(newFullscreen)
  }, [fullscreen, onFullscreenChange])

  // 处理 ESC 退出全屏
  useEffect(() => {
    if (!fullscreen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false)
        onFullscreenChange?.(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [fullscreen, onFullscreenChange])

  // 初始化 Three.js 场景
  useEffect(() => {
    if (!containerRef.current) return

    const container = containerRef.current
    const width = container.clientWidth
    const height = container.clientHeight

    console.log('[PointCloudViewer] Container size:', { width, height, fullscreen })

    // 创建场景
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1a2e)
    sceneRef.current = scene

    // 创建相机
    const camera = new THREE.PerspectiveCamera(
      75,
      width / height,
      0.1,
      1000
    )
    camera.position.set(10, 10, 10)
    camera.up.set(0, 0, 1)  // Z 轴向上
    cameraRef.current = camera

    // 创建渲染器
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(window.devicePixelRatio)
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // 创建控制器
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.screenSpacePanning = true
    controls.minDistance = 1
    controls.maxDistance = 500
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }
    controlsRef.current = controls

    // 创建坐标轴辅助器 (红=X, 绿=Y, 蓝=Z)
    const axesHelper = new THREE.AxesHelper(10)  // 长度为 10 单位
    scene.add(axesHelper)
    axesHelperRef.current = axesHelper

    // 创建网格辅助（X-Y 平面，Z=0）
    // GridHelper 默认在 X-Z 平面，Y 轴向上
    // 我们需要 Z 轴向上，所以网格应该在 X-Y 平面
    // 旋转 GridHelper 使它在 X-Y 平面
    const gridHelper = new THREE.GridHelper(100, 50, 0x444444, 0x222222)
    gridHelper.rotation.x = Math.PI / 2  // 绕 X 轴旋转 90 度，使网格在 X-Y 平面
    gridHelper.position.z = 0  // 网格放在 Z=0 高度
    scene.add(gridHelper)

    // 处理窗口大小变化
    const handleResize = () => {
      if (!cameraRef.current || !rendererRef.current || !containerRef.current) return

      const newWidth = containerRef.current.clientWidth
      const newHeight = containerRef.current.clientHeight

      console.log('[PointCloudViewer] Resize:', { newWidth, newHeight })

      camera.aspect = newWidth / newHeight
      camera.updateProjectionMatrix()
      renderer.setSize(newWidth, newHeight)
    }

    window.addEventListener('resize', handleResize)

    // 动画循环
    let animationId: number
    const animate = () => {
      animationId = requestAnimationFrame(animate)
      if (controlsRef.current) {
        controlsRef.current.update()
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current)
      }
    }
    animate()

    // 清理
    return () => {
      window.removeEventListener('resize', handleResize)
      cancelAnimationFrame(animationId)

      if (controlsRef.current) {
        controlsRef.current.dispose()
      }

      if (pointsRef.current) {
        pointsRef.current.geometry.dispose()
        if (pointsRef.current.material instanceof THREE.Material) {
          pointsRef.current.material.dispose()
        }
        sceneRef.current?.remove(pointsRef.current)
        pointsRef.current = null
      }

      // 清理坐标轴和网格
      if (axesHelperRef.current) {
        axesHelperRef.current.dispose()
        sceneRef.current?.remove(axesHelperRef.current)
        axesHelperRef.current = null
      }

      if (rendererRef.current) {
        rendererRef.current.dispose()
        const gl = rendererRef.current.getContext()
        const loseContext = gl?.getExtension('WEBGL_lose_context')
        loseContext?.loseContext()
        container.removeChild(rendererRef.current.domElement)
      }

      controlsRef.current = null
      cameraRef.current = null
      sceneRef.current = null
      rendererRef.current = null
    }
  }, [fullscreen])

  // 加载 PCD 数据
  useEffect(() => {
    if (!sceneRef.current || !pcdUrl) return

    const loader = new PCDLoader()

    loader.load(
      pcdUrl,
      (pcd) => {
        if (!sceneRef.current) return

        // 移除旧的点云
        if (pointsRef.current) {
          sceneRef.current.remove(pointsRef.current)
          pointsRef.current.geometry.dispose()
          if (pointsRef.current.material instanceof THREE.Material) {
            pointsRef.current.material.dispose()
          }
          pointsRef.current = null
        }

        // 创建点云几何体
        const geometry = pcd.geometry

        // 先检测边界框和坐标轴范围（在 center 之前）
        const positions = geometry.attributes.position.array as Float32Array
        let minX = Infinity, maxX = -Infinity
        let minY = Infinity, maxY = -Infinity
        let minZ = Infinity, maxZ = -Infinity

        for (let i = 0; i < positions.length; i += 3) {
          const x = positions[i]
          const y = positions[i + 1]
          const z = positions[i + 2]
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
        }

        const xRange = maxX - minX
        const yRange = maxY - minY
        const zRange = maxZ - minZ || 1

        console.log('[PointCloudViewer] Bounding box (before center):', {
          x: { min: minX, max: maxX, range: xRange },
          y: { min: minY, max: maxY, range: yRange },
          z: { min: minZ, max: maxZ, range: zRange }
        })

        // 注意：不再调用 geometry.center()，保持原始坐标用于颜色计算
        // geometry.center()  // 已禁用 - 会破坏高度信息

        // 打印 center 后的属性
        console.log('[PointCloudViewer] PCD geometry attributes:', Object.keys(geometry.attributes))
        console.log('[PointCloudViewer] Has color attribute:', !!geometry.attributes.color)
        console.log('[PointCloudViewer] Has intensity attribute:', !!geometry.attributes.intensity)
        console.log('[PointCloudViewer] Point count:', geometry.attributes.position?.count)

        // 检查现有颜色是否有效（可能 PCD 有 color 属性但值全为 0 或接近 0）
        let hasValidColors = false
        if (geometry.attributes.color && geometry.attributes.color.array) {
          const colorArray = geometry.attributes.color.array as Float32Array
          // 检查前 100 个颜色值，必须有非零值才算有效
          let nonZeroCount = 0
          for (let i = 0; i < Math.min(100, colorArray.length); i++) {
            if (colorArray[i] > 0.01) {
              nonZeroCount++
            }
          }
          hasValidColors = nonZeroCount > 10
          console.log('[PointCloudViewer] Non-zero color count:', nonZeroCount, 'hasValidColors:', hasValidColors)
        }

        // 如果没有有效的颜色数据，根据强度生成颜色
        if (!hasValidColors) {
          const positions = geometry.attributes.position.array as Float32Array
          const intensities = geometry.attributes.intensity?.array as Float32Array | undefined
          const colors = new Float32Array(positions.length)

          console.log('[PointCloudViewer] Generating colors...', {
            positionsCount: positions.length,
            hasIntensities: !!intensities,
            intensitiesCount: intensities?.length
          })

          // 如果有强度数据且分布合理，根据强度映射颜色
          if (intensities && intensities.length > 0) {
            // 计算强度的最小值、最大值、平均值
            let minIntensity = Infinity
            let maxIntensity = -Infinity
            let sumIntensity = 0
            for (let i = 0; i < intensities.length; i++) {
              const intensity = intensities[i]
              if (intensity < minIntensity) minIntensity = intensity
              if (intensity > maxIntensity) maxIntensity = intensity
              sumIntensity += intensity
            }
            const avgIntensity = sumIntensity / intensities.length

            console.log('[PointCloudViewer] Intensity stats:', {
              minIntensity,
              maxIntensity,
              avgIntensity,
              range: maxIntensity - minIntensity
            })

            // 计算强度的标准差和分布
            let variance = 0
            for (let i = 0; i < intensities.length; i++) {
              variance += Math.pow(intensities[i] - avgIntensity, 2)
            }
            variance /= intensities.length
            const stdDev = Math.sqrt(variance)

            console.log('[PointCloudViewer] Intensity stdDev:', stdDev)
            console.log('[PointCloudViewer] Intensity sample values (first 10):', intensities.slice(0, 10))

            // 使用强度着色（增强对比度）
            console.log('[PointCloudViewer] Using intensity-based coloring with contrast enhancement')
            _generateColorsFromHeight(positions, colors, intensities)
          } else {
            // 没有强度数据，根据径向距离生成颜色
            console.log('[PointCloudViewer] No intensity data, using radial distance coloring')
            _generateColorsFromHeight(positions, colors)
          }

          // 移除旧的 color 属性，添加新的颜色
          if (geometry.attributes.color) {
            geometry.deleteAttribute('color')
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
          console.log('[PointCloudViewer] Color attribute added to geometry')
        } else {
          console.log('[PointCloudViewer] PCD already has valid color attribute, using existing colors')
        }

        // 创建点云材质
        const material = new THREE.PointsMaterial({
          size: 0.05,  // 和参考实现一致
          vertexColors: true,
          sizeAttenuation: true,
        })

        // 创建点云对象
        const points = new THREE.Points(geometry, material)
        sceneRef.current.add(points)
        pointsRef.current = points

        // 调整相机位置 - 使用之前计算的边界框
        if (cameraRef.current && controlsRef.current) {
          // 点云中心
          const centerX = (minX + maxX) / 2
          const centerY = (minY + maxY) / 2
          const centerZ = (minZ + maxZ) / 2

          // 根据点云大小调整相机距离
          const maxDim = Math.max(xRange, yRange, zRange)
          const cameraDistance = maxDim * 2

          cameraRef.current.position.set(
            centerX + cameraDistance,
            centerY + cameraDistance,
            centerZ + cameraDistance
          )
          cameraRef.current.lookAt(centerX, centerY, centerZ)
          controlsRef.current.target.set(centerX, centerY, centerZ)
          controlsRef.current.update()

          // 根据点云大小调整坐标轴长度
          if (axesHelperRef.current) {
            const axesLength = maxDim * 0.3  // 坐标轴长度为点云最大维度的 30%
            axesHelperRef.current.dispose()
            sceneRef.current.remove(axesHelperRef.current)
            const newAxesHelper = new THREE.AxesHelper(axesLength)
            sceneRef.current.add(newAxesHelper)
            axesHelperRef.current = newAxesHelper
            console.log('[PointCloudViewer] AxesHelper size set to:', axesLength)
          }
        }
      },
      (xhr) => {
        // 加载进度
        console.log(`[PointCloudViewer] Loading PCD: ${(xhr.loaded / xhr.total) * 100}%`)
      },
      (error: unknown) => {
        console.error('[PointCloudViewer] Failed to load PCD:', error)
        onError?.(error instanceof Error ? error : new Error('Failed to load PCD'))
      }
    )
  }, [pcdUrl, onError])

  return (
    <div
      ref={containerRef}
      className={fullscreen ? 'fixed inset-0 z-50 bg-[#1a1a2e]' : ''}
      style={{
        width: '100%',
        height: '100%',
        minHeight: '400px',
        backgroundColor: '#1a1a2e',
        position: fullscreen ? 'fixed' : 'relative',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      }}
    >
      {/* 全屏控制按钮 */}
      <div
        className="absolute z-10 flex gap-2"
        style={{
          top: fullscreen ? '1rem' : '0.5rem',
          right: fullscreen ? '1rem' : '0.5rem',
        }}
      >
        <button
          onClick={toggleFullscreen}
          className="p-2 bg-black/50 hover:bg-black/70 rounded-lg text-white transition-colors"
          title={fullscreen ? '退出全屏 (Esc)' : '全屏预览'}
        >
          {fullscreen ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
})
