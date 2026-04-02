import { JSX, useEffect, useRef, useState } from 'react';
import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { fromLonLat } from 'ol/proj';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Icon from 'ol/style/Icon';
import LineString from 'ol/geom/LineString';
import { Style, Stroke, Fill, Circle as CircleStyle, Text } from 'ol/style';
import { Coordinate } from 'ol/coordinate';

import planeSrc from './plane.png';
import api from "./Api";

export default function App (): JSX.Element {
  const mapRef = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const vectorSource = useRef<VectorSource | null>(null);

  const animationRef = useRef<number | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const iconRef = useRef<Icon>(new Icon({
    src: planeSrc,
    scale: 0.5,
    rotation: 0,
  }));

  const currentStep = useRef<number>(0);
  const startTimeRef = useRef<number | null>(null);

  const [speed, setSpeed] = useState<number>(300); // км/ч
  const speedRef = useRef<number>(speed);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const [coords, setCoords] = useState<Coordinate[]>([]);
  const airplaneFeature = useRef<Feature<Point> | null>(null);

  // Функция для вычисления расстояния между двумя точками (в метрах)
  const getDistance = (coord1: Coordinate, coord2: Coordinate): number => {
    const [lon1, lat1] = coord1;
    const [lon2, lat2] = coord2;

    const R = 6371000; // радиус Земли в метрах
    const f1 = (lat1 * Math.PI) / 180;
    const f2 = (lat2 * Math.PI) / 180;
    const df = ((lat2 - lat1) * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(df / 2) * Math.sin(df / 2) +
      Math.cos(f1) * Math.cos(f2) *
      Math.sin(dl / 2) * Math.sin(dl / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // расстояние в метрах
  };

  // Загрузка данных и инициализация карты
  useEffect(() => {
    api.getRoute()
      .then(data => {
        if (map.current || !mapRef.current) return;

        const coordsData: Coordinate[] = data.map((c: { lon: number; lat: number; }) => fromLonLat([c.lon, c.lat]));
        const planeInitCoord = coordsData[0];
        setCoords(coordsData);

        vectorSource.current = new VectorSource();

      // Векторный слой
      const vectorLayer = new VectorLayer({
        source: vectorSource.current,
        style: new Style({
          image: new CircleStyle({
            radius: 6,
            fill: new Fill({ color: 'red' }),
            stroke: new Stroke({ color: 'white', width: 2 }),
          }),
          stroke: new Stroke({
            color: '#3399CC',
            width: 3,
          }),
          text: new Text({
            font: '14px sans-serif',
            fill: new Fill({ color: 'black' }),
            offsetY: -15,
          }),
        }),
      });

      // Инициализация карты
      map.current = new Map({
        target: mapRef.current,
        layers: [
          new TileLayer({
            source: new OSM(),
          }),
          vectorLayer
        ],
        view: new View({
          center: fromLonLat([30.3158, 59.9343]),
          zoom: 10,
        }),
      });

      // Добавление точек
      coordsData.forEach((c) => {
        vectorSource.current?.addFeature(new Feature(
          {geometry: new Point(c)}
        ))
      })

      // Добавление линий
      for (let i = 0; i < coordsData.length - 1; i++) {
        vectorSource.current?.addFeature(new Feature({
          geometry: new LineString([
            coordsData[i],
            coordsData[i+1],
          ]),
        }))

      }
      
      // Создание иконки ВС
      const planeFeature = new Feature<Point>(new Point(planeInitCoord));

      // Стиль иконки
      const iconStyle = new Style({
        image: iconRef.current,
      });
      planeFeature.setStyle(iconStyle);

      vectorSource.current?.addFeature(planeFeature);
      airplaneFeature.current = planeFeature;

    })
    .catch(e => {
      console.log(e)
    })

    return () => {
      if (map.current) map.current.setTarget(undefined);
    };
  }, []);

  const animateSegment = () => {
    if (currentStep.current >= coords.length - 1 || !airplaneFeature.current) {
      setIsAnimating(false);
      return;
    }

    const startCoord = coords[currentStep.current];
    const endCoord = coords[currentStep.current + 1];

    const distance = getDistance(startCoord, endCoord); // в метрах
    const speedMPS = (speedRef.current * 1000) / 3600; // км/ч → м/с
    const duration = (distance / speedMPS); // длительность в миллисекундах

    const [x1, y1] = startCoord;
    const [x2, y2] = endCoord;
    const dx = x2 - x1;
    const dy = y2 - y1;

    const step = (timestamp: number) => {
      if (startTimeRef.current === null) startTimeRef.current = timestamp;

      const elapsed = timestamp - startTimeRef.current;
      const t = Math.min(elapsed / duration, 1);

      // Интерполяция позиции
      const x = x1 + dx * t;
      const y = y1 + dy * t;

      if (airplaneFeature.current)
        airplaneFeature.current.setGeometry(new Point([x, y]));

      // Поворот
      const angle = Math.atan2(dy, dx); // угол всего сегмента
      iconRef.current.setRotation(1.5708 - angle);

      if (t < 1) {
        animationRef.current = requestAnimationFrame(step);
      } else {
        // Переход к следующему сегменту
        currentStep.current += 1;
        startTimeRef.current = null;

        // Продолжаем анимацию
        if (currentStep.current < coords.length - 1) {
          animationRef.current = requestAnimationFrame(animateSegment);
        } else {
          setIsAnimating(false);
        }
      }
    };

    animationRef.current = requestAnimationFrame(step);
  };

  const startAnimation = () => {
    if (isAnimating) return;
    if (currentStep.current >= coords.length - 1) {
      // Если маршрут пройден — начать заново
      currentStep.current = 0;

      if (airplaneFeature.current)
        airplaneFeature.current.setGeometry(new Point(coords[0]));
    }
    animateSegment();
    setIsAnimating(true);
  };

  const stopAnimation = () => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
      startTimeRef.current = null;
      setIsAnimating(false);
    }
  };

  const resetRoute = () => {
    stopAnimation();
    currentStep.current = 0;

    if (airplaneFeature.current)
      airplaneFeature.current.setGeometry(new Point(coords[0]));

    const view = map.current?.getView();
    view?.setCenter(coords[0]);
    view?.setZoom(10);
  };

  return (
    <div style={{ height: '100%' }}>
      <div style={{ marginBottom: '10px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={startAnimation} disabled={isAnimating}>
          Запустить
        </button>
        <button onClick={stopAnimation} disabled={!isAnimating}>
          Остановить
        </button>
        <button onClick={resetRoute}>
          Сбросить
        </button>

        {/* Инпут для выбора скорости */}
        <div style={{ marginLeft: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label>
            Скорость:
          </label>
          <input
            type="number"
            min="100"
            max="1200"
            step="50"
            value={speed}
            onChange={(e) => {
              const value = e.target.value;
              const num = Number(value);
              if (!isNaN(num) && num >= 100 && num <= 1200) {
                setSpeed(num);
              } else if (value === '') {
                // Позволяет временно очистить поле
                setSpeed(0);
              }
            }}
            style={{
              width: '80px',
              padding: '4px',
              borderRadius: '4px',
              border: '1px solid #ccc',
            }}
            aria-label="Скорость в км/ч"
          />
          <span>км/ч</span>
        </div>

      </div>

      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
    </div>    
  );
}
