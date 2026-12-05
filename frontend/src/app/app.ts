import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideIconConfig } from 'lucide-angular';
import { Shell } from './layout/shell';

@Component({
  selector: 'app-root',
  imports: [Shell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<app-shell />',
})
export class App {
  constructor() {
    // App-wide icon defaults: small and slightly lighter strokes suit a dense UI.
    const iconConfig = inject(LucideIconConfig);
    iconConfig.size = 16;
    iconConfig.strokeWidth = 1.75;
  }
}
