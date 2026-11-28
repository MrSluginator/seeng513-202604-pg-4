import { Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Button } from '../../../atoms/button/button';
import { Divider } from '../../../atoms/divider/divider';
import { TextInput } from '../../../atoms/text-input/text-input';
import { UserService } from '../../../services/user-service';
import {
  AccountType,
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

const ProfileUpdateForm = z.object(ProfileUpdate.shape);

@Component({
  selector: 'f-account',
  imports: [ReactiveFormsModule, Button, Divider, TextInput, FormField],
  templateUrl: './account.html',
  styleUrl: './account.css',
})
export class Account {
  private fb = inject(NonNullableFormBuilder);
  private userSvc = inject(UserService);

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
    this.userSvc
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
    // TODO: trigger password reset flow
  }

  protected save(): void {
    console.log('save');
    submit(this.form, async () => {
      const patch = toPatch({
        username: this.model().username,
        phone_number: this.model().phone_number,
      });
      if (Object.keys(patch).length === 0) return;

      await this.userSvc.updateMe(patch);
    });
  }
}
