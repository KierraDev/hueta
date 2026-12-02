import { Info } from 'lucide-react';
import Snackbar from '../garage/tma/components/Snackbar/Snackbar';

export default function TopNotice({ message }) {
  if (!message) return null;
  return (
    <div className="shop-top-notice">
      <Snackbar icon={<Info aria-hidden="true" />}
        title={message === 'Не хватает игровых рублей' ? 'Недостаточно баланса' : message} />
    </div>
  );
}
