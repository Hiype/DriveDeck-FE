import type { ScrapedListingDraft } from '../types';

export const SAMPLE_LISTINGS: ScrapedListingDraft[] = [
  {
    title: '2023 Porsche Taycan Cross Turismo 4S',
    make: 'Porsche',
    model: 'Taycan Cross Turismo 4S',
    year: 2023,
    price: 89500,
    currency: 'EUR',
    engineType: 'Electric',
    transmission: 'Automatic',
    mileageKm: 18400,
    color: 'Oak Green Metallic',
    fuelConsumption: '21.3 kWh/100km (452 km WLTP)',
    description:
      'Single-owner Taycan Cross Turismo 4S finished in Oak Green Metallic with adaptive air suspension, panoramic glass roof, and Sport Chrono Package. Full Porsche service history and battery health certificate included.',
    images: [
      '/src/assets/images/car_porsche_taycan_1797337361198.jpg',
      '/src/assets/images/car_interior_cockpit_1797337361654.jpg',
    ],
    categorizedFeatures: [
      {
        category: 'Performance',
        items: ['Adaptive Air Suspension', 'Sport Chrono Package', 'All-Wheel Drive', 'Rear-Axle Steering'],
      },
      {
        category: 'Comfort & Tech',
        items: ['Bose Surround Audio', 'Heated & Ventilated Seats', 'Head-Up Display', 'Apple CarPlay'],
      },
      {
        category: 'Safety',
        items: ['Matrix LED Headlights', 'Adaptive Cruise Control', '360 Surround Camera', 'Lane Keep Assist'],
      },
      {
        category: 'Exterior',
        items: ['Panoramic Glass Roof', '21-inch Cross Turismo Wheels', 'Roof Rails in Black'],
      },
    ],
    sourceUrl: 'https://finder.porsche.com',
  },
  {
    title: '2022 BMW M340i xDrive Touring',
    make: 'BMW',
    model: 'M340i xDrive Touring',
    year: 2022,
    price: 54900,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Automatic',
    mileageKm: 34200,
    color: 'Mineral Grey Metallic',
    fuelConsumption: '8.2 L/100km',
    description:
      'Inline-6 twin-scroll turbo touring estate in immaculate condition. Equipped with M Sport differential, Laserlight headlights, and Vernasca leather sport seats.',
    images: [
      '/src/assets/images/car_bmw_m340i_1797337360760.jpg',
      '/src/assets/images/car_interior_cockpit_1797337361654.jpg',
    ],
    categorizedFeatures: [
      {
        category: 'Performance',
        items: ['3.0L Inline-6 Turbo (374 hp)', 'M Sport Differential', 'Adaptive M Suspension', 'xDrive AWD'],
      },
      {
        category: 'Comfort & Tech',
        items: ['Harman Kardon Audio', 'BMW Live Cockpit Pro', 'Heated Steering Wheel', 'Wireless Charging'],
      },
      {
        category: 'Safety',
        items: ['BMW Laserlight', 'Driving Assistant Pro', 'Parking Assistant Plus'],
      },
    ],
    sourceUrl: 'https://www.autoscout24.com',
  },
  {
    title: '2024 Overland Trail EV Dual-Motor',
    make: 'Rivian',
    model: 'R1S Adventure',
    year: 2024,
    price: 76400,
    currency: 'EUR',
    engineType: 'Electric',
    transmission: 'Automatic',
    mileageKm: 9100,
    color: 'Forest Green',
    fuelConsumption: '23.0 kWh/100km (515 km Range)',
    description:
      'Dual-motor all-terrain electric SUV with expedition roof rack, air compressor, and 7-passenger seating. Stored indoors and fast-charge ready.',
    images: ['/src/assets/images/car_rivian_suv_1797337362472.jpg'],
    categorizedFeatures: [
      {
        category: 'Performance',
        items: ['Dual-Motor AWD', 'Adjustable Ride Height', 'All-Terrain Drive Modes'],
      },
      {
        category: 'Exterior',
        items: ['Expedition Roof Rack', '20-inch All-Terrain Tires', 'Full-Length Glass Roof'],
      },
      {
        category: 'Comfort & Tech',
        items: ['Vegan Leather Interior', 'Meridian Audio', 'Camp Speaker', '3-Zone Climate'],
      },
    ],
    sourceUrl: 'https://www.mobile.de',
  },
  {
    title: '2021 Audi RS5 Sportback Quattro',
    make: 'Audi',
    model: 'RS5 Sportback',
    year: 2021,
    price: 63800,
    currency: 'EUR',
    engineType: 'Petrol',
    transmission: 'Automatic',
    mileageKm: 41500,
    color: 'Mythos Black Satin',
    fuelConsumption: '9.4 L/100km',
    description:
      'Twin-turbo V6 Sportback wrapped in stealth satin film over Mythos Black. Includes RS Ceramic brakes, Carbon Optic package, and Bang & Olufsen 3D sound.',
    images: [
      '/src/assets/images/car_audi_rs5_1797337360035.jpg',
      '/src/assets/images/car_interior_cockpit_1797337361654.jpg',
    ],
    categorizedFeatures: [
      {
        category: 'Performance',
        items: ['2.9L Biturbo V6 (450 hp)', 'RS Sport Exhaust', 'Quattro Sport Differential'],
      },
      {
        category: 'Safety',
        items: ['Matrix LED with Laser', 'Blind Spot Monitoring', 'Top View Camera'],
      },
      {
        category: 'Interior',
        items: ['Honeycomb Nappa Leather', 'RS Alcantara Steering Wheel', 'Carbon Fiber Inlays'],
      },
    ],
    sourceUrl: 'https://www.autotrader.co.uk',
  },
];
