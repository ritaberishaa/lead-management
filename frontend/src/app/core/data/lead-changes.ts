import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { LeadView } from '../models/lead.model';

/**
 * Announces leads that were created or saved, so views that show leads (the list behind the lead
 * dialog) can refresh without a reload.
 */
@Injectable({ providedIn: 'root' })
export class LeadChanges {
  private readonly saved = new Subject<LeadView>();

  readonly saved$ = this.saved.asObservable();

  notifySaved(lead: LeadView): void {
    this.saved.next(lead);
  }
}
