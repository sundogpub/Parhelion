import { version } from '@cortex-js/compute-engine';

export const APP_VERSION = '0.2.0';
// The Compute Engine version, recorded in saved files so that parse drift can be detected (D001, D017).
export const ENGINE_VERSION: string = version;
