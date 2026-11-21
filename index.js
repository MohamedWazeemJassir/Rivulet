import { registerRootComponent } from 'expo';

import App from './App';
// Defines the background task for new-article alerts; it must be loaded at startup, before the app registers.
import './src/lib/notify';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
