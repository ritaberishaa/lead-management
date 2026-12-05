import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';

/** Donut showing a percentage. Pure SVG: no chart library needed for a single value. */
@Component({
  selector: 'app-conversion-ring',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative" [style.width.px]="size()" [style.height.px]="size()">
      <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" class="-rotate-90" aria-hidden="true">
        <circle [attr.cx]="center()" [attr.cy]="center()" [attr.r]="radius()" fill="none" class="stroke-zinc-100" [attr.stroke-width]="stroke()" />
        <circle
          [attr.cx]="center()"
          [attr.cy]="center()"
          [attr.r]="radius()"
          fill="none"
          class="stroke-brand-600 transition-[stroke-dashoffset] duration-700 ease-out"
          stroke-linecap="round"
          [attr.stroke-width]="stroke()"
          [attr.stroke-dasharray]="circumference()"
          [attr.stroke-dashoffset]="offset()"
        />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="tabular text-2xl font-semibold tracking-tight text-zinc-900">{{ value() | number: '1.0-2' }}%</span>
        <span class="text-[11.5px] text-zinc-500">{{ caption() }}</span>
      </div>
    </div>
  `,
})
export class ConversionRing {
  /** 0-100 */
  readonly value = input.required<number>();
  readonly caption = input('');
  readonly size = input(132);

  protected readonly stroke = computed(() => 10);
  protected readonly center = computed(() => this.size() / 2);
  protected readonly radius = computed(() => (this.size() - this.stroke()) / 2);
  protected readonly circumference = computed(() => 2 * Math.PI * this.radius());
  protected readonly offset = computed(() => {
    const clamped = Math.min(100, Math.max(0, this.value()));
    return this.circumference() * (1 - clamped / 100);
  });
}
