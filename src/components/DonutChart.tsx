import * as echarts from 'echarts/core'
import { PieChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption, EChartsType } from 'echarts/core'
import { useEffect, useRef } from 'react'

echarts.use([PieChart, TooltipComponent, CanvasRenderer])

export interface DonutSegment {
  label: string
  tipLabel?: string
  value: number
  color: string
}

const DEFAULT_RADIUS: [string, string] = ['55%', '70%']

/**
 * 与厂商一致的 ECharts 环形图：悬停扇区外径放大 5px，中心浮出百分比。
 * 容器需自行给出高度，饼心默认在图表区左侧 25%。
 */
export function DonutChart({
  segments,
  unit = '',
  centerX = '25%',
  radius = DEFAULT_RADIUS,
  tooltipPercent = true,
}: {
  segments: DonutSegment[]
  unit?: string
  centerX?: string
  radius?: [string, string]
  tooltipPercent?: boolean
}) {
  const holder = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<EChartsType | null>(null)

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const chart = echarts.init(el)
    chartRef.current = chart
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(el)
    return () => {
      observer.disconnect()
      chartRef.current = null
      chart.dispose()
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const option: EChartsCoreOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        // 外框由 formatter 自绘，与厂商一致：白底 + 扇区色 1px 边框 + 阴影
        backgroundColor: 'transparent',
        borderWidth: 0,
        padding: 0,
        shadowBlur: 0,
        extraCssText: 'box-shadow:none;',
        formatter: (params: { name?: string; value?: number; percent?: number; color?: string }) => {
          const value = Number(Number(params.value ?? 0).toFixed(2))
          const percent = tooltipPercent ? ` (${params.percent ?? 0}%)` : ''
          const text = `${params.name ?? ''} : ${value}${unit ? ` ${unit}` : ''}${percent}`
          return `<div style="white-space:nowrap;background:#fff;border:1px solid ${params.color};border-radius:4px;box-shadow:1px 2px 10px rgba(0,0,0,0.2);padding:10px;font-size:14px;line-height:21px;color:#666;">${text}</div>`
        },
      },
      series: [
        {
          type: 'pie',
          center: [centerX, '50%'],
          radius,
          avoidLabelOverlap: false,
          label: { show: false, position: 'center' },
          labelLine: { show: false },
          emphasis: {
            // 厂商 ECharts 默认值：外径放大 5px
            scale: true,
            scaleSize: 5,
            label: {
              show: true,
              // 沿用 series.label 的 center，不要再显式指定 position
              formatter: '{d} %',
              fontSize: 18,
              fontWeight: 'bold',
              color: '#fff',
              textBorderColor: 'rgba(0,0,0,0.8)',
              textBorderWidth: 2,
            },
          },
          data: segments.map((segment) => ({
            name: segment.tipLabel ?? segment.label,
            // 与厂商一致：数值保留两位小数
            value: Number(Math.max(0, segment.value).toFixed(2)),
            itemStyle: { color: segment.color },
          })),
        },
      ],
    }
    chart.setOption(option)
  }, [segments, unit, centerX, radius, tooltipPercent])

  return <div ref={holder} className="h-full w-full" />
}
