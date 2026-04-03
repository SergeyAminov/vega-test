import { Coordinate } from 'ol/coordinate';

export interface FlightPosition {
  coordinate: Coordinate;
  rotation: number; // угол поворота в радианах
}

export type OnPositionUpdate = (position: FlightPosition) => void;

export default class FlightSimulator {
  private coords: Coordinate[];
  private speedKmh: number = 300; // км/ч по умолчанию
  private currentStep: number = 0;
  private startTime: number | null = null;
  private animationId: number | null = null;

  private isRunning: boolean = false;
  private onUpdate: OnPositionUpdate;
  private segmentProgress: number = 0; // t от 0 до 1

  /**
   * Статическая функция для вычисления угла поворота между двумя координатами.
   * @param from Начальная координата [x1, y1]
   * @param to Конечная координата [x2, y2]
   * @returns Угол поворота в радианах
   */
  static calculateRotation(from: Coordinate, to: Coordinate): number {
    const [x1, y1] = from;
    const [x2, y2] = to;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const angle = Math.atan2(dy, dx);
    return Math.PI / 2 - angle; // коррекция для вертикальной иконки (нос вверх)
  }

  constructor(coords: Coordinate[], onUpdate: OnPositionUpdate) {
    this.coords = coords;
    this.onUpdate = onUpdate;
  }

  getCurrentStep(): number {
    return this.currentStep;
  }

  getSegmentProgress(): number {
    return this.segmentProgress;
  }

  setSpeed(speed: number): void {
    this.speedKmh = speed;
  }

  start(): void {
    if (this.isRunning || this.currentStep >= this.coords.length - 1) return;

    this.isRunning = true;
    if (this.startTime === null) {
      this.startTime = performance.now() - this.segmentProgress * this.getDurationForCurrentSegment();
    }
    this.animateSegment();
  }

  stop(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    if (this.startTime !== null) {
      const elapsed = performance.now() - this.startTime;
      const duration = this.getDurationForCurrentSegment();
      this.segmentProgress = Math.min(elapsed / duration, 1);
    }

    this.startTime = null;
    this.isRunning = false;
  }

  reset(): void {
    this.stop();
    this.currentStep = 0;
    this.segmentProgress = 0;
  }

  private getDistance(coord1: Coordinate, coord2: Coordinate): number {
    const [lon1, lat1] = coord1;
    const [lon2, lat2] = coord2;

    const R = 6371000; // радиус Земли в метрах
    const f1 = (lat1 * Math.PI) / 180;
    const f2 = (lat2 * Math.PI) / 180;
    const df = ((lat2 - lat1) * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(df / 2) * Math.sin(df / 2) +
      Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // расстояние в метрах
  }

  private getDurationForCurrentSegment(): number {
    const startCoord = this.coords[this.currentStep];
    const endCoord = this.coords[this.currentStep + 1];
    const distance = this.getDistance(startCoord, endCoord);
    const speedMPS = (this.speedKmh * 1000) / 3600;
    return (distance / speedMPS) * 1000; // в миллисекундах
  }

  private animateSegment = (timestamp: number = performance.now()) => {
    if (this.currentStep >= this.coords.length - 1) {
      this.isRunning = false;
      return;
    }

    const startCoord = this.coords[this.currentStep];
    const endCoord = this.coords[this.currentStep + 1];

    const distance = this.getDistance(startCoord, endCoord); // метры
    const speedMPS = (this.speedKmh * 1000) / 3600; // м/с
    const duration = distance / speedMPS; // секунды → миллисекунды

    const [x1, y1] = startCoord;
    const [x2, y2] = endCoord;
    const dx = x2 - x1;
    const dy = y2 - y1;

    if (this.startTime === null) this.startTime = timestamp;
    const elapsed = timestamp - this.startTime;
    const t = Math.min(elapsed / duration, 1);

    // Интерполяция
    const x = x1 + dx * t;
    const y = y1 + dy * t;

    // Угол поворота
    const angle = Math.atan2(dy, dx);
    const rotation = Math.PI / 2 - angle; // корректировка под ориентацию изображения

    this.onUpdate({ coordinate: [x, y], rotation });

    if (t < 1) {
      this.animationId = requestAnimationFrame(this.animateSegment);
    } else {
      // корректировка под ориентацию изображения
      this.currentStep += 1;
      this.startTime = null;
      this.segmentProgress = 0;

      if (this.currentStep < this.coords.length - 1) {
        this.animationId = requestAnimationFrame(this.animateSegment);
      } else {
        this.isRunning = false;
      }
    }
  };
}
