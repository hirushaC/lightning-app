// Background tasks must be defined at module scope before anything else runs, because the OS
// can launch the app headlessly (no UI) just to deliver a geofence or location event.
import './src/background/tasks';
import { registerRootComponent } from 'expo';
import App from './src/App';

registerRootComponent(App);
