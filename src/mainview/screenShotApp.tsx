
import Electrobun, { Electroview } from "electrobun/view"
import { useRef, useState, useEffect, useCallback, StrictMode } from "react"
import { MyWebviewRPCType } from "./type"
// @ts-ignore
import "./index.css";
import { createRoot } from "react-dom/client"

interface SelectionRect {
  x: number
  y: number
  width: number
  height: number
}

interface Annotation {
  id: string
  type: "rect" | "circle" | "arrow" | "brush" | "text"
  color: string
  strokeWidth: number
  points: { x: number; y: number }[]
  text?: string
}

type ResizeHandle = "top" | "bottom" | "left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right" | null
type Tool = "select" | "rect" | "circle" | "arrow" | "brush" | "text"

export default function ScreenshotApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const textInputRef = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)
  const [selection, setSelection] = useState<SelectionRect | null>(null)
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [resizeHandle, setResizeHandle] = useState<ResizeHandle>(null)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [selectionComplete, setSelectionComplete] = useState(false)

  // 标注相关状态
  const [currentTool, setCurrentTool] = useState<Tool>("select")
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [currentAnnotation, setCurrentAnnotation] = useState<Annotation | null>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [annotationColor, setAnnotationColor] = useState("#ef4444")
  const [strokeWidth, setStrokeWidth] = useState(3)
  const [textInput, setTextInput] = useState("")
  const [textPosition, setTextPosition] = useState<{ x: number; y: number } | null>(null)

  // 标注拖拽状态
  const [isDraggingAnnotation, setIsDraggingAnnotation] = useState(false)
  const [draggingAnnotationId, setDraggingAnnotationId] = useState<string | null>(null)
  const [annotationDragOffset, setAnnotationDragOffset] = useState({ x: 0, y: 0 })

  const [windowSize, setWindowSize] = useState({ width: 0, height: 0 })

  // 工具栏显示控制 - 只有在非拖拽/调整状态时显示
  const [showToolbar, setShowToolbar] = useState(true)

  // 工具栏拖拽相关状态
  const [isDraggingToolbar, setIsDraggingToolbar] = useState(false)
  const [toolbarDragOffset, setToolbarDragOffset] = useState({ x: 0, y: 0 })
  const [customToolbarPos, setCustomToolbarPos] = useState<{ x: number; y: number } | null>(null)
  
  // 保存成功弹窗状态
  const [showSaveSuccess, setShowSaveSuccess] = useState(false)
  
  // 正在编辑的原文字标注（用于取消时恢复）
  const [editingAnnotation, setEditingAnnotation] = useState<Annotation | null>(null)

  const resetData = () => {
    setSelection(null)
    setStartPoint({ x: 0, y: 0 })
    setIsDragging(false)
    setIsResizing(false)
    setResizeHandle(null)
    setDragStart({ x: 0, y: 0 })
    setSelectionComplete(false)
    setAnnotations([])
    setCurrentTool("select");
    setCustomToolbarPos(null)
  }
  // 监听窗口大小变化
  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight })
    }
    handleResize();
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // 文字输入弹窗打开时自动聚焦
  useEffect(() => {
    if (textPosition) {
      // 使用 setTimeout 确保 DOM 已经渲染
      const timer = setTimeout(() => {
        textInputRef.current?.focus()
        // 选中所有文字以便直接替换
        textInputRef.current?.select()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [textPosition])
  const handleImageData = (event: CustomEventInit) => {
    const img = new Image();
    img.crossOrigin = "anonymous"
    img.src = event.detail;
    resetData();
    img.onload = () => {
      setImage(img)
    }

  }
  // 加载示例图片
  useEffect(() => {
    window.addEventListener('screenshot-data' as any, handleImageData);
    return () => {
      window.removeEventListener('screenshot-data', handleImageData)
    }
  }, [])

  // 标准化选区（处理负宽高）
  const normalizeSelection = (sel: SelectionRect): SelectionRect => {
    return {
      x: sel.width < 0 ? sel.x + sel.width : sel.x,
      y: sel.height < 0 ? sel.y + sel.height : sel.y,
      width: Math.abs(sel.width),
      height: Math.abs(sel.height),
    }
  }

  // 绘制标注
  const drawAnnotation = (ctx: CanvasRenderingContext2D, annotation: Annotation) => {
    ctx.strokeStyle = annotation.color
    ctx.fillStyle = annotation.color
    ctx.lineWidth = annotation.strokeWidth
    ctx.lineCap = "round"
    ctx.lineJoin = "round"

    switch (annotation.type) {
      case "rect":
        if (annotation.points.length >= 2) {
          const [start, end] = annotation.points
          ctx.strokeRect(
            Math.min(start.x, end.x),
            Math.min(start.y, end.y),
            Math.abs(end.x - start.x),
            Math.abs(end.y - start.y)
          )
        }
        break

      case "circle":
        if (annotation.points.length >= 2) {
          const [start, end] = annotation.points
          const radiusX = Math.abs(end.x - start.x) / 2
          const radiusY = Math.abs(end.y - start.y) / 2
          const centerX = Math.min(start.x, end.x) + radiusX
          const centerY = Math.min(start.y, end.y) + radiusY
          ctx.beginPath()
          ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI)
          ctx.stroke()
        }
        break

      case "arrow":
        if (annotation.points.length >= 2) {
          const [start, end] = annotation.points
          const headLength = 15
          const angle = Math.atan2(end.y - start.y, end.x - start.x)

          ctx.beginPath()
          ctx.moveTo(start.x, start.y)
          ctx.lineTo(end.x, end.y)
          ctx.stroke()

          // 箭头头部
          ctx.beginPath()
          ctx.moveTo(end.x, end.y)
          ctx.lineTo(
            end.x - headLength * Math.cos(angle - Math.PI / 6),
            end.y - headLength * Math.sin(angle - Math.PI / 6)
          )
          ctx.moveTo(end.x, end.y)
          ctx.lineTo(
            end.x - headLength * Math.cos(angle + Math.PI / 6),
            end.y - headLength * Math.sin(angle + Math.PI / 6)
          )
          ctx.stroke()
        }
        break

      case "brush":
        if (annotation.points.length >= 2) {
          ctx.beginPath()
          ctx.moveTo(annotation.points[0].x, annotation.points[0].y)
          for (let i = 1; i < annotation.points.length; i++) {
            ctx.lineTo(annotation.points[i].x, annotation.points[i].y)
          }
          ctx.stroke()
        }
        break

      case "text":
        if (annotation.points.length >= 1 && annotation.text) {
          ctx.font = `${annotation.strokeWidth * 6}px sans-serif`
          ctx.fillText(annotation.text, annotation.points[0].x, annotation.points[0].y)
        }
        break
    }
  }

  // 绘制canvas
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !image || !container) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // 设置 canvas 尺寸为容器尺寸
    const containerWidth = container.clientWidth
    const containerHeight = container.clientHeight

    canvas.width = containerWidth
    canvas.height = containerHeight

    // 绘制原图（覆盖整个 canvas）
    ctx.drawImage(image, 0, 0, containerWidth, containerHeight)

    // 绘制遮罩层
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)"
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // 如果有选区，清除选区部分的遮罩，显示原图
    if (selection) {
      const { x, y, width, height } = normalizeSelection(selection)

      // 只有当选区有实际大小时才绘制
      if (width < 1 && height < 1) return

      // 清除选区
      ctx.clearRect(x, y, width, height)

      // 计算原图在 canvas 上的缩放比例
      const scaleX = image.width / containerWidth
      const scaleY = image.height / containerHeight

      // 重新绘制选区内的原图
      ctx.drawImage(
        image,
        x * scaleX, y * scaleY, width * scaleX, height * scaleY,
        x, y, width, height
      )

      // 绘制所有标注
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, width, height)
      ctx.clip()

      annotations.forEach((annotation) => {
        drawAnnotation(ctx, annotation)
      })

      // 绘制当前正在绘制的标注
      if (currentAnnotation) {
        drawAnnotation(ctx, currentAnnotation)
      }

      ctx.restore()

      // 绘制选区边框
      ctx.strokeStyle = "#3b82f6"
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, width, height)

      // 绘制调整大小的手柄
      if (selectionComplete && currentTool === "select") {
        const handleSize = 8
        ctx.fillStyle = "#3b82f6"

        // 四个角
        ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x + width - handleSize / 2, y - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x - handleSize / 2, y + height - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x + width - handleSize / 2, y + height - handleSize / 2, handleSize, handleSize)

        // 四条边的中点
        ctx.fillRect(x + width / 2 - handleSize / 2, y - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x + width / 2 - handleSize / 2, y + height - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x - handleSize / 2, y + height / 2 - handleSize / 2, handleSize, handleSize)
        ctx.fillRect(x + width - handleSize / 2, y + height / 2 - handleSize / 2, handleSize, handleSize)
      }
    }
  }, [image, selection, selectionComplete, annotations, currentAnnotation, currentTool, windowSize])

  // 获取鼠标在canvas上的位置
  const getMousePos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  // 检测鼠标是否点击了某个标注
  const getClickedAnnotation = (mouseX: number, mouseY: number): string | null => {
    if (!selection || !selectionComplete || currentTool !== "select") return null

    const normalized = normalizeSelection(selection)
    
    for (let i = annotations.length - 1; i >= 0; i--) {
      const annotation = annotations[i]
      
      if (annotation.type === "rect" || annotation.type === "circle") {
        if (annotation.points.length >= 2) {
          const [start, end] = annotation.points
          const minX = Math.min(start.x, end.x)
          const minY = Math.min(start.y, end.y)
          const maxX = Math.max(start.x, end.x)
          const maxY = Math.max(start.y, end.y)
          
          if (mouseX >= minX && mouseX <= maxX && mouseY >= minY && mouseY <= maxY) {
            return annotation.id
          }
        }
      } else if (annotation.type === "arrow") {
        if (annotation.points.length >= 2) {
          const [start, end] = annotation.points
          const threshold = 10
          
          const dist = pointToLineDistance(mouseX, mouseY, start.x, start.y, end.x, end.y)
          if (dist < threshold) {
            return annotation.id
          }
        }
      } else if (annotation.type === "brush") {
        if (annotation.points.length >= 2) {
          const threshold = annotation.strokeWidth + 5
          
          for (let j = 0; j < annotation.points.length - 1; j++) {
            const start = annotation.points[j]
            const end = annotation.points[j + 1]
            const dist = pointToLineDistance(mouseX, mouseY, start.x, start.y, end.x, end.y)
            if (dist < threshold) {
              return annotation.id
            }
          }
        }
      } else if (annotation.type === "text") {
        if (annotation.points.length >= 1 && annotation.text) {
          const [pos] = annotation.points
          const textWidth = annotation.text.length * annotation.strokeWidth * 4
          const textHeight = annotation.strokeWidth * 8
          
          if (mouseX >= pos.x && mouseX <= pos.x + textWidth && 
              mouseY >= pos.y - textHeight && mouseY <= pos.y) {
            return annotation.id
          }
        }
      }
    }
    
    return null
  }

  // 计算点到线段的距离
  const pointToLineDistance = (px: number, py: number, x1: number, y1: number, x2: number, y2: number): number => {
    const A = px - x1
    const B = py - y1
    const C = x2 - x1
    const D = y2 - y1

    const dot = A * C + B * D
    const lenSq = C * C + D * D
    let param = -1

    if (lenSq !== 0) param = dot / lenSq

    let xx, yy

    if (param < 0) {
      xx = x1
      yy = y1
    } else if (param > 1) {
      xx = x2
      yy = y2
    } else {
      xx = x1 + param * C
      yy = y1 + param * D
    }

    const dx = px - xx
    const dy = py - yy
    return Math.sqrt(dx * dx + dy * dy)
  }

  // 计算标注的边界框
  const getAnnotationBounds = (annotation: Annotation): { minX: number; minY: number; maxX: number; maxY: number } => {
    if (annotation.type === "text") {
      // 文字标注：point[0] 是文字左下角位置
      const pos = annotation.points[0]
      const text = annotation.text || ""
      const textWidth = text.length * annotation.strokeWidth * 4
      const textHeight = annotation.strokeWidth * 8
      return {
        minX: pos.x,
        minY: pos.y - textHeight,
        maxX: pos.x + textWidth,
        maxY: pos.y
      }
    } else if (annotation.type === "rect" || annotation.type === "circle") {
      // 矩形和圆形：由两个点决定对角
      const [start, end] = annotation.points
      return {
        minX: Math.min(start.x, end.x),
        minY: Math.min(start.y, end.y),
        maxX: Math.max(start.x, end.x),
        maxY: Math.max(start.y, end.y)
      }
    } else if (annotation.type === "arrow") {
      // 箭头：需要考虑箭头头部的大小
      const [start, end] = annotation.points
      const headLength = 15
      const angle = Math.atan2(end.y - start.y, end.x - start.x)
      const head1X = end.x - headLength * Math.cos(angle - Math.PI / 6)
      const head1Y = end.y - headLength * Math.sin(angle - Math.PI / 6)
      const head2X = end.x - headLength * Math.cos(angle + Math.PI / 6)
      const head2Y = end.y - headLength * Math.sin(angle + Math.PI / 6)
      return {
        minX: Math.min(start.x, end.x, head1X, head2X),
        minY: Math.min(start.y, end.y, head1Y, head2Y),
        maxX: Math.max(start.x, end.x, head1X, head2X),
        maxY: Math.max(start.y, end.y, head1Y, head2Y)
      }
    } else {
      // 画笔：所有点的边界
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      annotation.points.forEach(p => {
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x)
        maxY = Math.max(maxY, p.y)
      })
      return { minX, minY, maxX, maxY }
    }
  }

  // 检测鼠标在哪个调整手柄上
  const getResizeHandle = (mouseX: number, mouseY: number): ResizeHandle => {
    if (!selection || !selectionComplete || currentTool !== "select") return null

    const { x, y, width, height } = normalizeSelection(selection)
    const handleSize = 12

    if (Math.abs(mouseX - x) < handleSize && Math.abs(mouseY - y) < handleSize) return "top-left"
    if (Math.abs(mouseX - (x + width)) < handleSize && Math.abs(mouseY - y) < handleSize) return "top-right"
    if (Math.abs(mouseX - x) < handleSize && Math.abs(mouseY - (y + height)) < handleSize) return "bottom-left"
    if (Math.abs(mouseX - (x + width)) < handleSize && Math.abs(mouseY - (y + height)) < handleSize) return "bottom-right"

    if (Math.abs(mouseY - y) < handleSize && mouseX > x && mouseX < x + width) return "top"
    if (Math.abs(mouseY - (y + height)) < handleSize && mouseX > x && mouseX < x + width) return "bottom"
    if (Math.abs(mouseX - x) < handleSize && mouseY > y && mouseY < y + height) return "left"
    if (Math.abs(mouseX - (x + width)) < handleSize && mouseY > y && mouseY < y + height) return "right"

    return null
  }

  // 检测鼠标是否在选区内
  const isInsideSelection = (mouseX: number, mouseY: number): boolean => {
    if (!selection) return false
    const { x, y, width, height } = normalizeSelection(selection)
    return mouseX > x && mouseX < x + width && mouseY > y && mouseY < y + height
  }

  // 获取光标样式
  const getCursorStyle = (handle: ResizeHandle, isInside: boolean): string => {
    if (currentTool !== "select" && selectionComplete && isInside) return "crosshair"
    if (handle === "top" || handle === "bottom") return "ns-resize"
    if (handle === "left" || handle === "right") return "ew-resize"
    if (handle === "top-left" || handle === "bottom-right") return "nwse-resize"
    if (handle === "top-right" || handle === "bottom-left") return "nesw-resize"
    if (isInside && selectionComplete && currentTool === "select") return "move"
    return "crosshair"
  }

  // 鼠标按下
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getMousePos(e)

    // 如果选择了标注工具且在选区内
    if (currentTool !== "select" && selectionComplete && isInsideSelection(pos.x, pos.y)) {
      if (currentTool === "text") {
        setTextPosition(pos)
        return
      }

      setIsDrawing(true)
      setCurrentAnnotation({
        id: Date.now().toString(),
        type: currentTool,
        color: annotationColor,
        strokeWidth: strokeWidth,
        points: [pos],
      })
      return
    }

    const handle = getResizeHandle(pos.x, pos.y)

    if (handle) {
      setIsResizing(true)
      setResizeHandle(handle)
      setDragStart(pos)
      setShowToolbar(false)
    } else {
      const annotationId = getClickedAnnotation(pos.x, pos.y)
      if (annotationId) {
        const annotation = annotations.find(a => a.id === annotationId)
        if (annotation && annotation.points.length > 0) {
          // 单击标注执行拖拽
          const firstPoint = annotation.points[0]
          setAnnotationDragOffset({
            x: pos.x - firstPoint.x,
            y: pos.y - firstPoint.y
          })
          setDraggingAnnotationId(annotationId)
          setIsDraggingAnnotation(true)
          setShowToolbar(false)
          return
        }
      } else if (isInsideSelection(pos.x, pos.y) && selectionComplete && currentTool === "select") {
        setIsDragging(true)
        setDragStart(pos)
        setShowToolbar(false)
      } else if (currentTool === "select") {
        setIsSelecting(true)
        setStartPoint(pos)
        setSelection({ x: pos.x, y: pos.y, width: 0, height: 0 })
        setSelectionComplete(false)
        setAnnotations([])
      }
    }
  }

  // 双击编辑文字标注
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!selectionComplete || currentTool !== "select") return
    
    const pos = getMousePos(e)
    const annotationId = getClickedAnnotation(pos.x, pos.y)
    
    if (annotationId) {
      const annotation = annotations.find(a => a.id === annotationId)
      // 只有文字标注才能编辑
      if (annotation && annotation.type === "text") {
        // 保存原标注以便取消时恢复
        setEditingAnnotation(annotation)
        setTextPosition({ x: annotation.points[0].x, y: annotation.points[0].y })
        setTextInput(annotation.text || "")
        // 删除原来的文字标注，用户编辑后会重新创建
        setAnnotations(annotations.filter(a => a.id !== annotationId))
      }
    }
  }

  // 鼠标移动
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getMousePos(e)
    const canvas = canvasRef.current

    // 更新光标
    if (canvas) {
      const handle = getResizeHandle(pos.x, pos.y)
      const isInside = isInsideSelection(pos.x, pos.y)
      const annotationId = getClickedAnnotation(pos.x, pos.y)
      canvas.style.cursor = annotationId && currentTool === "select" ? "move" : getCursorStyle(handle, isInside)
    }

    // 绘制标注
    if (isDrawing && currentAnnotation) {
      if (currentAnnotation.type === "brush") {
        setCurrentAnnotation({
          ...currentAnnotation,
          points: [...currentAnnotation.points, pos],
        })
      } else {
        setCurrentAnnotation({
          ...currentAnnotation,
          points: [currentAnnotation.points[0], pos],
        })
      }
      return
    }

    // 拖拽标注
    if (isDraggingAnnotation && draggingAnnotationId && selection) {
      const normalized = normalizeSelection(selection)
      const targetX = pos.x - annotationDragOffset.x
      const targetY = pos.y - annotationDragOffset.y

      setAnnotations(annotations.map(annotation => {
        if (annotation.id !== draggingAnnotationId) return annotation

        // 使用统一的函数计算标注边界
        const { minX, minY, maxX, maxY } = getAnnotationBounds(annotation)

        // 计算标注的宽度和高度
        const width = maxX - minX
        const height = maxY - minY

        // 计算标注可以移动的边界
        const leftBoundary = normalized.x
        const rightBoundary = normalized.x + normalized.width - width
        const topBoundary = normalized.y
        const bottomBoundary = normalized.y + normalized.height - height

        // 将目标位置限制在边界内
        const finalX = Math.max(leftBoundary, Math.min(targetX, rightBoundary))
        const finalY = Math.max(topBoundary, Math.min(targetY, bottomBoundary))

        // 计算偏移量
        const offsetX = finalX - annotation.points[0].x
        const offsetY = finalY - annotation.points[0].y

        return {
          ...annotation,
          points: annotation.points.map(p => ({
            x: p.x + offsetX,
            y: p.y + offsetY
          }))
        }
      }))
      return
    }

    if (isSelecting) {
      setSelection({
        x: Math.min(startPoint.x, pos.x),
        y: Math.min(startPoint.y, pos.y),
        width: Math.abs(pos.x - startPoint.x),
        height: Math.abs(pos.y - startPoint.y),
      })
    } else if (isDragging && selection) {
      const dx = pos.x - dragStart.x
      const dy = pos.y - dragStart.y
      const normalized = normalizeSelection(selection)
      const canvas = canvasRef.current
      if (!canvas) return

      const newX = normalized.x + dx
      const newY = normalized.y + dy

      setSelection({
        x: Math.max(0, Math.min(newX, canvas.width - normalized.width)),
        y: Math.max(0, Math.min(newY, canvas.height - normalized.height)),
        width: normalized.width,
        height: normalized.height,
      })
      setDragStart(pos)
    } else if (isResizing && selection && resizeHandle) {
      const normalized = normalizeSelection(selection)
      let newSelection = { ...normalized }

      switch (resizeHandle) {
        case "top":
          newSelection.height = normalized.height - (pos.y - normalized.y)
          newSelection.y = pos.y
          break
        case "bottom":
          newSelection.height = pos.y - normalized.y
          break
        case "left":
          newSelection.width = normalized.width - (pos.x - normalized.x)
          newSelection.x = pos.x
          break
        case "right":
          newSelection.width = pos.x - normalized.x
          break
        case "top-left":
          newSelection.width = normalized.width - (pos.x - normalized.x)
          newSelection.height = normalized.height - (pos.y - normalized.y)
          newSelection.x = pos.x
          newSelection.y = pos.y
          break
        case "top-right":
          newSelection.width = pos.x - normalized.x
          newSelection.height = normalized.height - (pos.y - normalized.y)
          newSelection.y = pos.y
          break
        case "bottom-left":
          newSelection.width = normalized.width - (pos.x - normalized.x)
          newSelection.height = pos.y - normalized.y
          newSelection.x = pos.x
          break
        case "bottom-right":
          newSelection.width = pos.x - normalized.x
          newSelection.height = pos.y - normalized.y
          break
      }

      setSelection(newSelection)
    }
  }, [isSelecting, isDragging, isResizing, isDrawing, selection, startPoint, dragStart, resizeHandle, selectionComplete, currentAnnotation, currentTool, isDraggingAnnotation, draggingAnnotationId, annotationDragOffset, annotations])

  // 鼠标松开
  const handleMouseUp = () => {
    // 完成标注
    if (isDrawing && currentAnnotation) {
      if (currentAnnotation.points.length >= 2 || currentAnnotation.type === "text") {
        setAnnotations([...annotations, currentAnnotation])
      }
      setCurrentAnnotation(null)
      setIsDrawing(false)
      // 完成标注绘制后自动切换回选择工具，便于拖拽标注
      setCurrentTool("select")
      return
    }

    if (isSelecting && selection) {
      const normalized = normalizeSelection(selection)
      if (normalized.width > 10 && normalized.height > 10) {
        setSelection(normalized)
        setSelectionComplete(true)
        setShowToolbar(true)
      } else {
        setSelection(null)
        setSelectionComplete(false)
        setShowToolbar(false)
      }
    }
    setIsSelecting(false)
    setIsDragging(false)
    setIsResizing(false)
    setResizeHandle(null)
    setIsDraggingAnnotation(false)
    setDraggingAnnotationId(null)
    if (selectionComplete && selection) {
      setShowToolbar(true)
    }
  }

  // 添加文字标注
  const handleAddText = () => {
    if (textPosition && textInput.trim()) {
      const newAnnotation: Annotation = {
        id: Date.now().toString(),
        type: "text",
        color: annotationColor,
        strokeWidth: strokeWidth,
        points: [textPosition],
        text: textInput,
      }
      setAnnotations([...annotations, newAnnotation])
      setTextInput("")
      setTextPosition(null)
      setEditingAnnotation(null)
       // 完成标注绘制后自动切换回选择工具，便于拖拽标注
      setCurrentTool("select")
    }
  }

  // 取消文字编辑
  const handleCancelTextEdit = () => {
    // 如果是编辑模式，恢复原标注
    if (editingAnnotation) {
      setAnnotations([...annotations, editingAnnotation])
      setEditingAnnotation(null)
    }
    setTextInput("")
    setTextPosition(null)
  }

  // 撤销最后一个标注
  const handleUndo = () => {
    setAnnotations(annotations.slice(0, -1))
  }

  // 清除所有标注
  const handleClearAnnotations = () => {
    setAnnotations([])
  }

  // 保存截图
  const handleSave = async () => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!selection || !image || !canvas || !container) return

    const normalized = normalizeSelection(selection)
    const containerWidth = container.clientWidth
    const containerHeight = container.clientHeight

    // 计算原图在 canvas 上的缩放比例
    const scaleX = image.width / containerWidth
    const scaleY = image.height / containerHeight

    // 计算原图中对应的区域
    const srcX = normalized.x * scaleX
    const srcY = normalized.y * scaleY
    const srcWidth = normalized.width * scaleX
    const srcHeight = normalized.height * scaleY

    const tempCanvas = document.createElement("canvas")
    tempCanvas.width = srcWidth
    tempCanvas.height = srcHeight
    const tempCtx = tempCanvas.getContext("2d")

    if (tempCtx) {
      // 绘制原图
      tempCtx.drawImage(
        image,
        srcX,
        srcY,
        srcWidth,
        srcHeight,
        0,
        0,
        srcWidth,
        srcHeight
      )

      // 绘制所有标注（需要偏移和缩放）
      tempCtx.save()
      tempCtx.scale(scaleX, scaleY)
      tempCtx.translate(-normalized.x, -normalized.y)
      annotations.forEach((annotation) => {
        drawAnnotation(tempCtx, annotation)
      })
      tempCtx.restore()

      const link = document.createElement("a")
      let dataUrl = tempCanvas.toDataURL("image/png")
      link.download = `screenshot-${Date.now()}.png`
      link.href = dataUrl
      link.click();
      //保存到剪贴板
      const blob = await fetch(dataUrl).then(res => res.blob())
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob })
      ]);
      
      // 显示保存成功弹窗
      setShowSaveSuccess(true)
      resetData()
      // 等待500ms后关闭窗口
      setTimeout(() => {
        setShowSaveSuccess(false)
        getElectroView().rpc?.request.closeScreenshotWindow()
      }, 1000)
    }
  }

  // 关闭/取消选区
  const handleClose = () => {
    resetData();
    getElectroView().rpc?.request.closeScreenshotWindow();
  }

  // 获取工具栏样式
  const getToolbarStyle = () => {
    if (!selection) return {}
    const normalized = normalizeSelection(selection)
    const containerWidth = canvasRef.current?.width || 1
    const containerHeight = canvasRef.current?.height || 1
    const toolbarWidth = 400

    if (customToolbarPos) {
      return {
        left: `${Math.max(0, Math.min(customToolbarPos.x, containerWidth - toolbarWidth)) / containerWidth * 100}%`,
        top: `${Math.max(0, Math.min(customToolbarPos.y, containerHeight - 50)) / containerHeight * 100}%`,
        transform: 'none' as const,
        cursor: 'move',
      }
    }

    const isFullScreen = normalized.x <= 5 && normalized.y <= 5 &&
      normalized.width >= containerWidth - 10 &&
      normalized.height >= containerHeight - 10

    if (isFullScreen) {
      return {
        left: '50%',
        top: `${Math.min((normalized.y + normalized.height + 20) / containerHeight * 100, 95)}%`,
        transform: 'translateX(-50%)',
        cursor: 'move',
      }
    }

    const selectionCenterX = normalized.x + normalized.width / 2
    const isLeft = selectionCenterX < containerWidth / 2

    return {
      left: isLeft ? `${Math.min(normalized.x, containerWidth - toolbarWidth) / containerWidth * 100}%` : 'auto',
      right: isLeft ? 'auto' : `${Math.min(containerWidth - normalized.x - normalized.width, containerWidth - toolbarWidth) / containerWidth * 100}%`,
      top: `${Math.min((normalized.y + normalized.height + 20) / containerHeight * 100, 95)}%`,
      transform: 'none' as const,
      cursor: 'move',
    }
  }

  // 工具栏拖拽开始
  const handleToolbarMouseDown = (e: React.MouseEvent) => {
    // 排除按钮和输入元素（如滑块），防止拖拽工具栏时触发其他交互
    const target = e.target as HTMLElement
    if (target.closest('button') || target.tagName === 'INPUT') return

    e.preventDefault()
    const container = containerRef.current
    if (!container) return

    const toolbarElement = e.currentTarget as HTMLElement
    const containerRect = container.getBoundingClientRect()
    const toolbarRect = toolbarElement.getBoundingClientRect()

    const currentToolbarX = toolbarRect.left - containerRect.left
    const currentToolbarY = toolbarRect.top - containerRect.top

    setIsDraggingToolbar(true)
    setToolbarDragOffset({
      x: e.clientX - containerRect.left - currentToolbarX,
      y: e.clientY - containerRect.top - currentToolbarY,
    })
  }

  const handleContainerMouseMove = (e: MouseEvent) => {
    const container = containerRef.current
    if (!container) return

    const rect = container.getBoundingClientRect()
    const x = e.clientX - rect.left - toolbarDragOffset.x
    const y = e.clientY - rect.top - toolbarDragOffset.y

    setCustomToolbarPos({ x, y })
  }

  const handleContainerMouseUp = () => {
    setIsDraggingToolbar(false)
  }
  // 工具栏拖拽移动
  useEffect(() => {
    if (!isDraggingToolbar) return


    window.addEventListener('mousemove', handleContainerMouseMove)
    window.addEventListener('mouseup', handleContainerMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleContainerMouseMove)
      window.removeEventListener('mouseup', handleContainerMouseUp)
    }
  }, [isDraggingToolbar, toolbarDragOffset])

  const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#8b5cf6", "#ffffff", "#000000"]
  const tools: { id: Tool; icon: React.ReactNode; label: string }[] = [
    {
      id: "select",
      label: "选择",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
        </svg>
      ),
    },
    {
      id: "rect",
      label: "矩形",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 18h16M4 6v12M20 6v12" />
        </svg>
      ),
    },
    {
      id: "circle",
      label: "椭圆",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <circle cx="12" cy="12" r="9" />
        </svg>
      ),
    },
    {
      id: "arrow",
      label: "箭头",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
        </svg>
      ),
    },
    {
      id: "brush",
      label: "画笔",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
      ),
    },
    {
      id: "text",
      label: "文字",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      ),
    },
  ]

  return (
    <div className="fixed inset-0 bg-gray-900 overflow-hidden">

      {/* 全屏 Canvas 容器 */}
      <div
        ref={containerRef}
        className="absolute inset-0"
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          className="w-full h-full object-cover"
          style={{ display: image ? "block" : "none" }}
        />

        {!image && (
          <div className="w-full h-full flex items-center justify-center text-gray-500">
            加载图片中...
          </div>
        )}

        {/* 文字输入弹窗 */}
        {textPosition && (
          <div
            className="absolute bg-gray-800/95 backdrop-blur-md border border-gray-600/50 rounded-lg p-3 shadow-2xl z-20"
            style={{
              left: `${textPosition.x / (canvasRef.current?.width || 1) * 100}%`,
              top: `${textPosition.y / (canvasRef.current?.height || 1) * 100}%`,
            }}
          >
            <input
              ref={textInputRef}
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="输入文字..."
              className="bg-gray-700/80 text-white px-3 py-2 rounded-lg border border-gray-600/50 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 w-48"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddText()
                if (e.key === "Escape") handleCancelTextEdit()
              }}
            />
            <div className="flex gap-2 mt-2">
              <button
                onClick={handleAddText}
                className="flex-1 px-3 py-1 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors text-sm"
              >
                确定
              </button>
              <button
                onClick={handleCancelTextEdit}
                className="flex-1 px-3 py-1 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors text-sm"
              >
                取消
              </button>
            </div>
          </div>
        )}

        {/* 选区尺寸信息 - 选区左下角 */}
      

        {/* 选区完成后的工具栏 - 在选区下方，与保存关闭按钮在同一行 */}
        {selectionComplete && selection && showToolbar && (
          <div
            className="absolute flex items-center gap-2 z-20"
            style={getToolbarStyle()}
            onMouseDown={handleToolbarMouseDown}
          >
            {/* 标注工具栏 */}
            <div className="flex items-center gap-1 bg-gray-800/95 backdrop-blur-sm p-1.5 rounded-lg shadow-xl">
              {/* 工具选择 */}
              <div className="flex items-center gap-0.5 border-r border-gray-600 pr-1.5 mr-1">
                {tools.map((tool) => (
                  <button
                    key={tool.id}
                    onClick={() => setCurrentTool(tool.id)}
                    className={`p-1.5 rounded transition-colors ${currentTool === tool.id
                      ? "bg-blue-500 text-white"
                      : "text-gray-400 hover:bg-gray-700 hover:text-white"
                      }`}
                    title={tool.label}
                  >
                    {tool.icon}
                  </button>
                ))}
              </div>

              {/* 颜色选择 */}
              <div className="flex items-center gap-0.5 border-r border-gray-600 pr-1.5 mr-1">
                {colors.map((color) => (
                  <button
                    key={color}
                    onClick={() => setAnnotationColor(color)}
                    className={`w-5 h-5 rounded-full border-2 transition-transform ${annotationColor === color ? "border-white scale-110" : "border-transparent"
                      }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              {/* 撤销/清除 */}
              <div className="flex items-center gap-0.5">
                <button
                  onClick={handleUndo}
                  disabled={annotations.length === 0}
                  className="p-1.5 rounded text-gray-400 hover:bg-gray-700 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="撤销"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                  </svg>
                </button>
                <button
                  onClick={handleClearAnnotations}
                  disabled={annotations.length === 0}
                  className="p-1.5 rounded text-gray-400 hover:bg-gray-700 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="清除全部"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
                  {/* 线条粗细 */}
            <div className="flex items-center gap-1.5 border-r border-gray-600 pr-1.5 mr-1">
              <input
                type="range"
                min="1"
                max="10"
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="w-16 accent-blue-500"
              />
              <span className="text-gray-400 text-xs w-3">{strokeWidth}</span>
            </div>
            {/* 保存/关闭按钮 */}
            <button
              onClick={handleSave}
              className="px-3 py-1.5 bg-green-500 text-white text-sm rounded-lg hover:bg-green-600 transition-colors flex items-center gap-1.5 shadow-lg"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </button>
            <button
              onClick={handleClose}
              className="px-3 py-1.5 bg-red-500 text-white text-sm rounded-lg hover:bg-red-600 transition-colors flex items-center gap-1.5 shadow-lg"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div
              className=" py-1  text-white text-xs rounded shadow-lg"
            >
              {Math.round(normalizeSelection(selection).width)} x {Math.round(normalizeSelection(selection).height)} px
            </div>
          </div>
        )}

        {/* 保存成功弹窗 */}
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center transition-opacity duration-500 ${
            showSaveSuccess ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div
            className={`rounded-3xl p-8 transform transition-all duration-500 ${
              showSaveSuccess ? "scale-100 translate-y-0" : "scale-90 translate-y-8"
            }`}
            style={{
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              backgroundColor: "rgba(30, 30, 30, 0.92)",
              boxShadow: "0 25px 80px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
            }}
          >
            <div className="flex flex-col items-center">
              {/* 成功图标 */}
              <div
                className={`relative w-20 h-20 flex items-center justify-center mb-6 transition-all duration-500 ${
                  showSaveSuccess ? "scale-100 opacity-100" : "scale-50 opacity-0"
                }`}
              >
                {/* 外圈动画 */}
                <div
                  className={`absolute inset-0 rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 opacity-30 ${
                    showSaveSuccess ? "animate-ping" : ""
                  }`}
                  style={{ animationDuration: "1.5s" }}
                />
                {/* 内圈 */}
                <div
                  className="w-16 h-16 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg"
                  style={{
                    boxShadow: "0 8px 32px rgba(52, 211, 153, 0.4)",
                  }}
                >
                  <svg
                    className="w-8 h-8 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2.5}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
              </div>
              {/* 标题 */}
              <h3
                className={`text-xl font-bold text-white mb-2 transition-all duration-300 delay-150 ${
                  showSaveSuccess ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
                }`}
              >
                保存成功
              </h3>
              {/* 描述 */}
              <p
                className={`text-sm text-gray-300 transition-all duration-300 delay-250 ${
                  showSaveSuccess ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
                }`}
              >
                已复制到剪贴板
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// 定义 RPC 并分发数据
const myWebviewRPC = Electroview.defineRPC<MyWebviewRPCType>({
  handlers: {
    requests: {
      receiveScreenshotPath: (data: { path: string }) => {
        console.log("收到图片数据", data);
        // 发送自定义事件通知 React 组件
        const event = new CustomEvent("screenshot-data", { detail: data.path });
        window.dispatchEvent(event);
      },
    },
  },
});
let viewInstance: Electroview<typeof myWebviewRPC> | null = null;

export const getElectroView = (): Electroview<typeof myWebviewRPC> => {
  if (!viewInstance) {
    // 初始化单例
    viewInstance = new Electrobun.Electroview({ rpc: myWebviewRPC });
  }
  return viewInstance;
};
getElectroView();
// 定义一个全局扩展接口（可选，为了让 TS 不报错）
declare global {
  interface Window {
    __reactRoot?: any;
  }
}

const container = document.getElementById("root")!;

// 如果全局还没有 root，则创建一个；否则复用现有的
if (!window.__reactRoot) {
  window.__reactRoot = createRoot(container);
}
window.__reactRoot.render(
  <StrictMode>
    <ScreenshotApp />
  </StrictMode>,
);