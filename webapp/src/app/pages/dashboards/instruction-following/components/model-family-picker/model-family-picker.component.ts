import {Component, EventEmitter, Input, Output} from '@angular/core';

import {ProjectionFamilyDropdownViewModel} from '../../interfaces/instruction-following.interface';

export interface ModelFamilyGroupSelectionEvent {
  familyId: string;
  selectAll: boolean;
  sectionId?: string;
}

@Component({
  selector: 'app-model-family-picker',
  templateUrl: './model-family-picker.component.html',
  styleUrl: './model-family-picker.component.scss',
  standalone: false,
})
export class ModelFamilyPickerComponent {
  @Input() groups: ReadonlyArray<ProjectionFamilyDropdownViewModel> = [];
  @Input() selectedCount = 0;
  @Input() openFamilyId: string | null = null;
  @Input() label = 'Models:';

  @Output() openFamilyIdChange = new EventEmitter<string | null>();
  @Output() toggleModel = new EventEmitter<string>();
  @Output() selectGroup = new EventEmitter<ModelFamilyGroupSelectionEvent>();
  @Output() clearAll = new EventEmitter<void>();

  onToggleDropdown(familyId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openFamilyIdChange.emit(this.openFamilyId === familyId ? null : familyId);
  }

  onToggleModel(modelId: string): void {
    this.toggleModel.emit(modelId);
  }

  onSelectGroup(familyId: string, selectAll: boolean, sectionId?: string): void {
    this.selectGroup.emit({familyId, selectAll, sectionId});
  }

  onClearAll(): void {
    this.openFamilyIdChange.emit(null);
    this.clearAll.emit();
  }
}
