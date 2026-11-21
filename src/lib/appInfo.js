// Single place for app metadata shown in Settings and the About page.
import app from '../../app.json';

export const VERSION = (app.expo && app.expo.version) || '1.0.0';
export const REPO_URL = 'https://github.com/MohamedWazeemJassir/Rivulet';
export const ISSUES_URL = `${REPO_URL}/issues/new`;
export const RELEASES_URL = `${REPO_URL}/releases`;
