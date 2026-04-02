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

  // Инициализация карты и загрузка маршрута
  useEffect(() => {
    api.getRoute()
      .then(data => {
        if (map.current || !mapRef.current) return;

        const coordsData: Coordinate[] = data.map((c: { lon: number; lat: number }) =>
          fromLonLat([c.lon, c.lat])
        );
        setCoords(coordsData);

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
            center: fromLonLat([30.3158, 59.9343]),
            zoom: 10,
          }),
        });

        // Добавление точек и линий
        coordsData.forEach(coord => {
          vectorSource.current?.addFeature(new Feature({ geometry: new Point(coord) }));
        });

        for (let i = 0; i < coordsData.length - 1; i++) {
          vectorSource.current?.addFeature(new Feature({
            geometry: new LineString([coordsData[i], coordsData[i + 1]]),
          }));
        }

        // Инициализация самолёта
        const planeFeature = new Feature<Point>(new Point(coordsData[0]));
        planeFeature.setStyle(new Style({ image: iconRef.current }));
        vectorSource.current?.addFeature(planeFeature);
        airplaneFeature.current = planeFeature;

        // Инициализация симулятора
        flightSimulator.current = new FlightSimulator(coordsData, ({ coordinate, rotation }) => {
          if (airplaneFeature.current) {
            airplaneFeature.current.setGeometry(new Point(coordinate));
            iconRef.current.setRotation(rotation);
          }
        });
      })
      .catch(e => console.error(e));

    return () => {
      if (map.current) map.current.setTarget(undefined);
    };
  }, []);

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
