import { JSX, useCallback, useEffect, useRef, useState } from 'react';
import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { fromLonLat, toLonLat } from 'ol/proj';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Icon from 'ol/style/Icon';
import LineString from 'ol/geom/LineString';
import { Style, Stroke, Fill, Circle as CircleStyle } from 'ol/style';
import { Coordinate } from 'ol/coordinate';

import planeSrc from './plane.png';
import api from './Api';
import FlightSimulator from './FlightSimulator';

import styles from './controls.module.css';

export default function App(): JSX.Element {
  const mapRef = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);

  const vectorSource = useRef<VectorSource | null>(null); // Весь маршрут
  const progressSource = useRef<VectorSource | null>(null); // Пройденный путь

  const airplaneFeature = useRef<Feature<Point> | null>(null);
  const iconRef = useRef<Icon>(new Icon({
    src: planeSrc,
    scale: 0.5,
    rotation: 0,
  }));

  const flightSimulator = useRef<FlightSimulator | null>(null);

  const [isAnimating, setIsAnimating] = useState(false);
  const [speed, setSpeed] = useState<number>(300);
  const [coords, setCoords] = useState<Coordinate[]>([]);
  const [currentPosition, setCurrentPosition] = useState<Coordinate>([0, 0]);

  // Обновление отрисовки пройденного маршрута
  const updateProgressPath = useCallback((currentCoord: Coordinate) => {
    if (!progressSource.current || coords.length === 0) return;

    progressSource.current.clear();

    const segments: Coordinate[] = [];
    const currentStep = flightSimulator.current?.getCurrentStep() ?? 0;

    // Все пройденные контрольные точки
    for (let i = 0; i <= currentStep; i++) {
      segments.push(coords[i]);
    }

    // Добавляем текущую позицию, если она не совпадает с последней точкой
    if (currentStep < coords.length - 1) {
      segments.push(currentCoord);
    }

    if (segments.length > 1) {
      progressSource.current.addFeature(new Feature({
        geometry: new LineString(segments)
      }));
    }
  }, [coords]);

  const loadRoute = useCallback(() => {
    api.getRoute()
      .then(data => {
        const coordsData: Coordinate[] = data.map((c: { lon: number; lat: number }) =>
          fromLonLat([c.lon, c.lat])
        );
        setCoords(coordsData);
      })
      .catch(e => console.error('Ошибка при загрузке маршрута:', e));
  }, []);

  // Загрузка карты
  useEffect(() => {
    if (map.current || !mapRef.current) return;

    // Основной источник — весь маршрут
    vectorSource.current = new VectorSource();
    // Источник для пройденного пути
    progressSource.current = new VectorSource();

    // Слой для оставшегося маршрута
    const routeLayer = new VectorLayer({
      source: vectorSource.current,
      style: new Style({
        stroke: new Stroke({
          color: '#1c3c6b',
          width: 3,
          lineDash: [5, 5],
        }),
      }),
    });

    // Слой для пройденного пути
    const progressLayer = new VectorLayer({
      source: progressSource.current,
      style: new Style({
        stroke: new Stroke({
          color: '#1c3c6b',
          width: 3,
        }),
      }),
    });

    // Создание объекта карты
    map.current = new Map({
      target: mapRef.current,
      layers: [
        new TileLayer({ source: new OSM() }),
        progressLayer,
        routeLayer,
      ],
      view: new View({
        center: fromLonLat([30, 60]),
        zoom: 10,
      }),
    });
  }, []);

  // Инициализация маршрута после получения координат
  useEffect(() => {
    if (coords.length === 0) return;

    // Стили для начальной и конечной точек
    const startCoord = coords[0];
    const endCoord = coords[coords.length - 1];

    const startFeature = new Feature({
      geometry: new Point(startCoord),
    });
    startFeature.setStyle(new Style({
      image: new CircleStyle({
        radius: 7,
        fill: new Fill({ color: 'rgba(0, 0, 0, 0)', }),
        stroke: new Stroke({ color: '#134b9e', width: 3 }),
      }),
    }));

    const endFeature = new Feature({
      geometry: new Point(endCoord),
    });
    endFeature.setStyle(new Style({
      image: new CircleStyle({
        radius: 7,
        fill: new Fill({ color: 'rgba(0, 0, 0, 0)', }),
        stroke: new Stroke({ color: '#178143', width: 3 }),
      }),
    }));

    vectorSource.current?.addFeatures([startFeature, endFeature]);

    // Добавление линий
    for (let i = 0; i < coords.length - 1; i++) {
      vectorSource.current?.addFeature(new Feature({
        geometry: new LineString([coords[i], coords[i + 1]]),
      }));
    }

    // Инициализация самолёта
    const planeFeature = new Feature<Point>(new Point(coords[0]));
    planeFeature.setStyle(new Style({ image: iconRef.current }));
    vectorSource.current?.addFeature(planeFeature);
    airplaneFeature.current = planeFeature;

    // Выставление начального угла поворота иконки
    if (coords.length > 1) {
      const rotation = FlightSimulator.calculateRotation(coords[0], coords[1]);
      iconRef.current.setRotation(rotation);
    }

    // Инициализация симулятора
    flightSimulator.current = new FlightSimulator(coords, ({ coordinate, rotation }) => {
      if (airplaneFeature.current) {
        airplaneFeature.current.setGeometry(new Point(coordinate));
        iconRef.current.setRotation(rotation);
      }

      // Обновляем пройденный маршрут
      updateProgressPath(coordinate);

      // Обновляем текущую позицию для отображения
      const [lon, lat] = toLonLat(coordinate);
      setCurrentPosition([parseFloat(lon.toFixed(5)), parseFloat(lat.toFixed(5))]);
    });

    return () => {
      if (map.current) map.current.setTarget(undefined);
    };
  }, [coords, updateProgressPath]);

  // Синхронизация скорости
  useEffect(() => {
    if (flightSimulator.current) {
      flightSimulator.current.setSpeed(speed);
    }
  }, [speed]);

  const startAnimation = () => {
    if (isAnimating || !flightSimulator.current) return;
    flightSimulator.current.start();
    setIsAnimating(true);
  };

  const stopAnimation = () => {
    if (!flightSimulator.current) return;
    flightSimulator.current.stop();
    setIsAnimating(false);
  };

  const toggleAnimation = () => {
    if (isAnimating) {
      stopAnimation();
    } else {
      startAnimation();
    }
  };

  const resetRoute = () => {
    stopAnimation();
    if (flightSimulator.current) {
      flightSimulator.current.reset();
    }
    if (airplaneFeature.current && coords.length > 0) {
      airplaneFeature.current.setGeometry(new Point(coords[0]));
    }
    const view = map.current?.getView();
    view?.setCenter(coords[0]);
    view?.setZoom(10);

    // Выставление начального угла поворота иконки
    if (coords.length > 1) {
      const rotation = FlightSimulator.calculateRotation(coords[0], coords[1]);
      iconRef.current.setRotation(rotation);
    }

    // Очистка пройденного пути
    progressSource.current?.clear();
    setCurrentPosition([0, 0]);
  };

  const handleSpeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const num = Number(value);
    if (!isNaN(num)) {
      setSpeed(num);
    } else if (value === '') {
      setSpeed(0);
    }
  };

  return (
    <div className={styles.mapHolder}>
      {/* Панель управления */}
      <div className={styles.controls}>
        {/* Кнопки */}
        <button className={styles.button} onClick={loadRoute}>
          Загрузить маршрут
        </button>

        {/* Кнопка Старт/Стоп */}
        <button
          className={styles.playPauseButton}
          onClick={toggleAnimation}
          aria-label={isAnimating ? 'Остановить' : 'Запустить'}
        >
          {isAnimating ? (
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="white">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="white">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <button className={styles.button} onClick={resetRoute}>
          Сбросить
        </button>

        {/* Инпут скорости */}
        <div className={styles.inputGroup}>
          <label className={styles.label}>
            Скорость:
          </label>
          <input
            type="number"
            min="0"
            step={50}
            value={speed}
            onChange={handleSpeedChange}
            className={styles.input}
            aria-label="Скорость в км/ч"
          />
          <span className={styles.unit}>км/ч</span>
        </div>
      </div>

      {/* Отображение текущих координат ВС */}
      <div className={styles.coordinates}>
        <span>Ш: {currentPosition[1]}</span>
        <span>Д: {currentPosition[0]}</span>
      </div>

      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
