import { Component, effect, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Button } from '../../../atoms/button/button';
import { Divider } from '../../../atoms/divider/divider';
import { TextInput } from '../../../atoms/text-input/text-input';
import { UserService } from '../../../services/user-service';
import {
  ForgotPasswordRequest,
  ProfileUpdate,
  UserMe,
} from '../../../../models/user.schema';
import {
  form,
  FormField,
  readonly,
  submit,
  validateStandardSchema,
} from '@angular/forms/signals';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { toPatch } from '../../../../utils/format';
import { z } from 'zod';
import { AuthService } from '../../../services/auth-service';

const ProfileUpdateForm = z.object(ProfileUpdate.shape);

@Component({
  selector: 'f-account',
  imports: [ReactiveFormsModule, Button, Divider, TextInput, FormField],
  templateUrl: './account.html',
  styleUrl: './account.css',
})
export class Account {
  private userApi = inject(UserService);
  private auth = inject(AuthService);

  protected model = signal<UserMe>({
    id: '',
    username: '',
    phone_number: '',
    email: '',
    spark_rating: 0,
    account_type: 'standard',
    created_at: new Date(),
  });

  protected form = form(this.model, (path) => {
    validateStandardSchema(path, ProfileUpdateForm);
    readonly(path.email);
  });

  protected bio = signal('');
  protected password = signal('********');

  protected loading = signal(true);

  constructor() {
    effect(() => console.log('form errors:', this.form().errorSummary()));
    this.userApi
      .getMe()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (me) => {
          this.model.set(me);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected changePicture(): void {
    // TODO: open image picker / upload flow
  }

  protected resetPassword(): void {
    const payload: ForgotPasswordRequest = { email: this.model().email };
    this.auth.forgotPassword(payload).subscribe({
      next: (res) => console.log(res),
      error: (err) => console.log(err),
    });
  }

  protected save(): void {
    submit(this.form, async () => {
      const patch = toPatch({
        username: this.model().username,
        phone_number: this.model().phone_number,
      });
      if (Object.keys(patch).length === 0) return;

      await this.userApi.updateMe(patch);
    });
  }
}
