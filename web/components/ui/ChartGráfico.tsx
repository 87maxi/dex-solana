"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { createChart, ColorType, CandlestickSeries } from "lightweight-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Timeframe options
export type Timeframe = "1H" | "4H" | "1D" | "7D" | "30D";

interface PricePoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface ChartGráficoProps {
  data?: PricePoint[];
  isLoading?: boolean;
  className?: string;
  height?: number;
  onTimeframeChange?: (timeframe: Timeframe) => void;
}

const formatTime = (date: Date): string => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export function ChartGráfico({
  data,
  isLoading = false,
  className,
  height = 350,
  onTimeframeChange,
}: ChartGráficoProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<ReturnType<typeof createChart> | null>(null);
  const seriesApiRef = useRef<CandlestickSeries | null>(null);
  const [currentTimeframe, setCurrentTimeframe] = useState<Timeframe>("1D");

  // Generate mock data if not provided
  const generateMockData = useCallback((): PricePoint[] => {
    const now = Date.now();
    const points: PricePoint[] = [];
    let price = 1.2345;

    for (let i = 100; i >= 0; i--) {
      const time = new Date(now - i * 3600 * 1000);
      const volatility = 0.02;
      // Use a seeded random approach to avoid instability
      const seed = i + now;
      const randomValue = ((Math.sin(seed) + 1) / 2);
      const change = (randomValue - 0.5) * volatility * price;
      const open = price;
      const close = price + change;
      const high = Math.max(open, close) + randomValue * volatility * 0.5;
      const low = Math.min(open, close) - randomValue * volatility * 0.5;

      points.push({
        time: formatTime(time),
        open,
        high,
        low,
        close,
      });

      price = close;
    }

    return points;
  }, []);

  // Initialize chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Destroy existing chart if any
    if (chartApiRef.current) {
      chartApiRef.current.remove();
      chartApiRef.current = null;
    }

    // Check if component is still mounted
    if (!chartContainerRef.current) return;

    // Create new chart
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#334155",
      },
      grid: {
        vertLines: { type: ColorType.Solid, color: "rgba(148, 163, 184, 0.1)" },
        horzLines: { type: ColorType.Solid, color: "rgba(148, 163, 184, 0.1)" },
      },
      width: chartContainerRef.current.clientWidth,
      height: height,
      timeScale: {
        borderColor: "rgba(148, 163, 184, 0.2)",
        visible: true,
        rightEdgesVisible: true,
      },
      crosshair: {
        mode: 1, // CrosshairMode.Normal
        vertLine: {
          width: 1,
          color: "rgba(13, 148, 136, 0.3)",
          style: 3, // CrosshairLine.Dashed
          labelBackgroundColor: "rgba(13, 148, 136, 0.5)",
        },
        horzLine: {
          width: 1,
          color: "rgba(13, 148, 136, 0.3)",
          style: 3,
          labelBackgroundColor: "rgba(13, 148, 136, 0.5)",
        },
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.2)",
        visible: true,
        borderVisible: false,
      },
      leftPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.2)",
        visible: false,
      },
      timezone: "Etc/UTC",
      shapeTextDefaults: {
        fontSize: 11,
      },
      locale: "en",
      diagramLayout: {
        alignment: "left",
      },
      handleScroll: {
        horzMouseMoveDisabled: true,
        vertWheelDisabled: false,
      },
      handleScale: {
        axisDoubleClick: { type: "reset" },
        axisPressedMouseMove: { horz: false, vert: true },
        mouseWheel: true,
        pinch: true,
      },
    });

    // Add candlestick series
    const series = chart.addCandlestickSeries({
      upColor: "#14b8a6",
      downColor: "#ef4444",
      borderDownColor: "#ef4444",
      borderUpColor: "#14b8a6",
      wickDownColor: "#ef4444",
      wickUpColor: "#14b8a6",
    });

    chartApiRef.current = chart;
    seriesApiRef.current = series;

    // Resize observer
    const resizeObserver = new ResizeObserver((entries) => {
      if (entries[0]) {
        chart.applyOptions({ width: entries[0].contentRect.width });
      }
    });

    resizeObserver.observe(chartContainerRef.current);

    // Cleanup
    return () => {
      resizeObserver.disconnect();
      if (chartApiRef.current) {
        chart.remove();
        chartApiRef.current = null;
      }
    };
  }, [height]);

  // Update chart data
  useEffect(() => {
    if (!seriesApiRef.current) return;

    const chartData = data || generateMockData();
    seriesApiRef.current.setData(chartData);

    // Auto-scale to fit data (check if fitContent method exists)
    if (chartApiRef.current && typeof chartApiRef.current.fitContent === 'function') {
      chartApiRef.current.fitContent();
    }
  }, [data, generateMockData]);

  // Handle timeframe change
  const handleTimeframeChange = (timeframe: Timeframe) => {
    setCurrentTimeframe(timeframe);
    onTimeframeChange?.(timeframe);
  };

  const timeframes: Timeframe[] = ["1H", "4H", "1D", "7D", "30D"];

  // Get current price
  const currentPrice = data?.[data.length - 1]?.close || generateMockData().slice(-1)[0]?.close || 0;
  const previousPrice = data?.[data.length - 2]?.close || generateMockData().slice(-2)[0]?.close || 0;
  const priceChange = currentPrice - previousPrice;
  const priceChangePercent = ((priceChange / previousPrice) * 100).toFixed(2);

  const isPositive = priceChange >= 0;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-heading">
            Price Chart
          </CardTitle>
          <div className="flex items-center gap-4">
            {/* Timeframe selector */}
            <div className="flex rounded-lg bg-secondary p-0.5">
              {timeframes.map((tf) => (
                <button
                  key={tf}
                  onClick={() => handleTimeframeChange(tf)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200",
                    currentTimeframe === tf
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {/* Price display */}
        <div className="flex items-center gap-2 mb-4">
          <span className="text-2xl font-mono font-bold text-foreground">
            ${currentPrice.toFixed(4)}
          </span>
          <span
            className={cn(
              "text-sm font-semibold",
              isPositive ? "text-green-600" : "text-red-600"
            )}
          >
            {isPositive ? "+" : ""}{priceChange.toFixed(4)} ({priceChangePercent}%)
          </span>
        </div>

        {/* Chart container */}
        <div
          ref={chartContainerRef}
          className={cn(
            "w-full rounded-xl",
            isLoading && "animate-pulse"
          )}
          style={{ minHeight: height }}
        />

        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-background/50 flex items-center justify-center rounded-xl">
            <div className="flex flex-col items-center gap-2">
              <div className="h-6 w-6 border-2 border-ring/30 border-t-ring rounded-full animate-spin" />
              <span className="text-xs text-muted-foreground">Loading chart...</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default ChartGráfico;
