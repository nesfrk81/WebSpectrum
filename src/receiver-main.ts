import { startCastReceiver } from './cast/receiver';
import './receiver.css';

const canvas = document.querySelector<HTMLCanvasElement>('#visualizer');
if (!canvas) {
  throw new Error('Receiver canvas not found.');
}

startCastReceiver(canvas);
