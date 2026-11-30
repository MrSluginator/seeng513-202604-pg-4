import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth-service';
import { Icon } from '../../atoms/icon/icon';
import { Size } from '../../../models/types';

@Component({
  imports: [Icon],
  selector: 'f-profile-button',
  styleUrl: './profile-button.css',
  templateUrl: './profile-button.html',
})
export class ProfileButton {
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  id = input<string | null | undefined>();
  username = input.required<string | null>();
  avatar = input.required<string | null>();
  size = input<Size>('l');

  onClick() {
    console.log(this.avatar());
    const params = this.id() ? { id: this.id() } : undefined;
    this.router.navigate(['/profile'], { queryParams: params });
  }
}
