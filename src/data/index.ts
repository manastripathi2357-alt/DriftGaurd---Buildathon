import type { Snapshot } from '../engine/types';
import { fintech } from './fintech';
import { saas } from './saas';
import { staging } from './staging';

export const SNAPSHOTS: Snapshot[] = [fintech, saas, staging];
