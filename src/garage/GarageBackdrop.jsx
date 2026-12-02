export const cars = [
  { key: 'zhiguli', title: 'Жигули', image: '/zhiguli-garage.png', sound: '/audio/zhiguli-fart.mp3' },
  { key: 'supra', title: 'Супра', image: '/supra-garage.webp', sound: '/audio/supra-dyno.mp3' },
];

export function GarageBackdrop({ image }) {
  return (
    <div className="garage-backdrop" aria-hidden="true">
      <img src={image} alt="" draggable="false" />
    </div>
  );
}
