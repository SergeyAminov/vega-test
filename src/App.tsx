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
import api from './Api';
import FlightSimulator from './FlightSimulator';

import styles from './controls.module.css';

export default function App(): JSX.Element {
  const mapRef = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const vectorSource = useRef<VectorSource | null>(null);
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

  // Отдельный useEffect для загрузки маршрута
  useEffect(() => {
    api.getRoute()
      .then(data => {
        const coordsData: Coordinate[] = data.map((c: { lon: number; lat: number }) =>
          fromLonLat([c.lon, c.lat])
        );
        setCoords(coordsData);
      })
      .catch(e => console.error('Ошибка при загрузке маршрута:', e));
  }, []);

  // Инициализация карты после получения координат
  useEffect(() => {
    if (coords.length === 0 || map.current || !mapRef.current) return;

    vectorSource.current = new VectorSource();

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

    map.current = new Map({
      target: mapRef.current,
      layers: [
        new TileLayer({ source: new OSM() }),
        vectorLayer,
      ],
      view: new View({
        center: coords[0],
        zoom: 10,
      }),
    });

    // Добавление точек и линий
    coords.forEach(coord => {
      vectorSource.current?.addFeature(new Feature({ geometry: new Point(coord) }));
    });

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
    });

    return () => {
      if (map.current) map.current.setTarget(undefined);
    };
  }, [coords]);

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
  };

  return (
    <div className={styles.mapHolder}>
      {/* Панель управления поверх карты */}
      <div className={styles.controls}>
        <button className={styles.button} onClick={startAnimation} disabled={isAnimating}>
          Запустить
        </button>
        <button className={styles.button} onClick={stopAnimation} disabled={!isAnimating}>
          Остановить
        </button>
        <button className={styles.button} onClick={resetRoute}>
          Сбросить
        </button>

        <div className={styles.inputGroup}>
          <label className={styles.label}>
            Скорость:
          </label>
          <input
            type="number"
            min="0"
            step={50}
            value={speed}
            onChange={(e) => {
              const value = e.target.value;
              const num = Number(value);
              if (!isNaN(num)) {
                setSpeed(num);
              } else if (value === '') {
                setSpeed(0);
              }
            }}
            className={styles.input}
            aria-label="Скорость в км/ч"
          />
          <span className={styles.unit}>км/ч</span>
        </div>
      </div>

      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
