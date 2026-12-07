import { Component, Injectable, OnInit, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  ActivatedRoute, CanActivateFn, Router, RouterLink, RouterOutlet, provideRouter
} from '@angular/router';
import { firstValueFrom } from 'rxjs';

interface ListingFields {
  name: string;
  category: string;
  pickup: string;
  description: string;
}

interface Listing extends ListingFields {
  _id: string;
  canManage: boolean;
}

function errorText(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'The server is unreachable. Try again shortly.';
    return error.error?.message || `Request failed (${error.status}).`;
  }
  return 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
class Account {
  private http = inject(HttpClient);
  readonly email = signal<string | null>(null);

  async refresh() {
    const session = await firstValueFrom(
      this.http.get<{ email: string | null }>('/api/session')
    );
    this.email.set(session.email);
    return session.email;
  }

  async signOut() {
    await firstValueFrom(this.http.post('/api/logout', {}));
    this.email.set(null);
  }
}

const requireLogin: CanActivateFn = async () => {
  const account = inject(Account);
  const router = inject(Router);

  try {
    return await account.refresh() ? true : router.createUrlTree(['/login']);
  } catch {
    return router.createUrlTree(['/login']);
  }
};

@Component({
  selector: 'gear-board',
  imports: [RouterLink],
  template: `
    <section class="hero">
      <p class="eyebrow">Campus equipment sharing</p>
      <h1>Campus Gear Board</h1>
      <p>Find equipment to borrow or share something another student could use.</p>
      @if (account.email()) {
        <a class="button" routerLink="/listings/new">List an item</a>
      } @else {
        <a class="button" routerLink="/login">Log in to list an item</a>
      }
    </section>

    <section aria-labelledby="board-heading">
      <h2 id="board-heading">Gear listings</h2>
      @if (error) { <p class="error" role="alert">{{ error }}</p> }
      @if (loading) {
        <p role="status">Loading listings…</p>
      } @else if (!listings.length && !error) {
        <p>No gear has been listed yet.</p>
      }
      <div class="cards">
        @for (item of listings; track item._id) {
          <article class="card">
            <p class="category">{{ item.category }}</p>
            <h3>{{ item.name }}</h3>
            <p>{{ item.description }}</p>
            <p><strong>Campus pickup:</strong> {{ item.pickup }}</p>
            @if (account.email() && item.canManage) {
              <div class="actions">
                <a [routerLink]="['/listings', item._id, 'edit']">Edit</a>
                <button class="danger" [disabled]="deleting"
                  (click)="remove(item)">Delete</button>
              </div>
            }
          </article>
        }
      </div>
    </section>
  `
})
class Board implements OnInit {
  readonly account = inject(Account);
  private http = inject(HttpClient);
  listings: Listing[] = [];
  loading = true;
  deleting = false;
  error = '';

  async ngOnInit() {
    await this.load();
  }

  async load() {
    try {
      this.listings = await firstValueFrom(this.http.get<Listing[]>('/api/listings'));
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.loading = false;
    }
  }

  async remove(item: Listing) {
    if (!window.confirm(`Delete "${item.name}"?`)) return;

    this.deleting = true;
    this.error = '';

    try {
      await firstValueFrom(this.http.delete('/api/listings/' + item._id, {
        headers: { 'Content-Type': 'application/json' }
      }));
      this.listings = this.listings.filter(listing => listing._id !== item._id);
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.deleting = false;
    }
  }
}

@Component({
  selector: 'gear-account-form',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="panel">
      <h1>{{ registering ? 'Register' : 'Login' }}</h1>

      @if (!registering && registered) {
        <p role="status">Account created. Sign in with your new credentials.</p>
      }
      @if (error) { <p class="error" role="alert">{{ error }}</p> }

      <form #form="ngForm" (ngSubmit)="submit()">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" email
          autocomplete="email" [(ngModel)]="email" required>

        <label for="password">Password</label>
        <input id="password" name="password" type="password"
          [attr.autocomplete]="registering ? 'new-password' : 'current-password'"
          [minlength]="registering ? 8 : 0" [(ngModel)]="password" required>
        @if (registering) { <small>Use at least 8 characters.</small> }

        <button class="button" [disabled]="form.invalid || busy">
          {{ registering ? 'Create account' : 'Log in' }}
        </button>
      </form>

      @if (registering) {
        <p>Already have an account? <a routerLink="/login">Log in</a>.</p>
      } @else {
        <p>New to Campus Gear Board? <a routerLink="/register">Register</a>.</p>
      }
    </section>
  `
})
class AccountForm {
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private account = inject(Account);

  readonly registering = this.route.snapshot.data['registering'] === true;
  readonly registered = this.route.snapshot.queryParamMap.has('registered');

  email = '';
  password = '';
  error = '';
  busy = false;

  async submit() {
    this.busy = true;
    this.error = '';
    const body = { email: this.email, password: this.password };

    try {
      if (this.registering) {
        await firstValueFrom(this.http.post('/api/register', body));
        await this.router.navigate(['/login'], { queryParams: { registered: '1' } });
      } else {
        const result = await firstValueFrom(
          this.http.post<{ email: string }>('/api/login', body)
        );
        this.account.email.set(result.email);
        await this.router.navigate(['/']);
      }
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.busy = false;
    }
  }
}

@Component({
  selector: 'gear-listing-form',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="panel">
      <a routerLink="/">← Back to gear board</a>
      <h1>{{ id ? 'Edit listing' : 'List an item' }}</h1>
      @if (error) { <p class="error" role="alert">{{ error }}</p> }
      @if (loading) {
        <p role="status">Loading form…</p>
      } @else if (ready) {
        <p>Choose a public campus pickup location and leave out personal details.</p>
        <form #form="ngForm" (ngSubmit)="save()">
          <label for="name">Item name</label>
          <input id="name" name="name" [(ngModel)]="fields.name" maxlength="80" required>

          <label for="category">Category</label>
          <select id="category" name="category" [(ngModel)]="fields.category" required>
            <option value="">Choose a category</option>
            @for (category of categories; track category) {
              <option [value]="category">{{ category }}</option>
            }
          </select>

          <label for="pickup">Campus pickup location</label>
          <input id="pickup" name="pickup" [(ngModel)]="fields.pickup" maxlength="80" required>

          <label for="description">Description</label>
          <textarea id="description" name="description" rows="5"
            [(ngModel)]="fields.description" maxlength="300" required></textarea>

          <button class="button" [disabled]="form.invalid || busy">
            {{ id ? 'Save changes' : 'Publish listing' }}
          </button>
        </form>
      }
    </section>
  `
})
class ListingForm implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');

  fields: ListingFields = { name: '', category: '', pickup: '', description: '' };
  categories: string[] = [];
  loading = true;
  ready = false;
  busy = false;
  error = '';

  async ngOnInit() {
    try {
      this.categories = await firstValueFrom(this.http.get<string[]>('/api/categories'));

      if (this.id) {
        const { name, category, pickup, description } = await firstValueFrom(
          this.http.get<Listing>('/api/listings/' + this.id)
        );
        this.fields = { name, category, pickup, description };
      }

      this.ready = true;
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.loading = false;
    }
  }

  async save() {
    this.busy = true;
    this.error = '';

    try {
      const request = this.id
        ? this.http.patch('/api/listings/' + this.id, this.fields)
        : this.http.post('/api/listings', this.fields);

      await firstValueFrom(request);
      await this.router.navigate(['/']);
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.busy = false;
    }
  }
}

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header class="topbar">
      <div class="shell nav">
        <a class="brand" routerLink="/">
          <span class="logo" aria-hidden="true">CG</span> Campus Gear Board
        </a>

        <nav aria-label="Account">
          @if (account.email()) {
            <button type="button" class="nav-button" [disabled]="signingOut"
              (click)="logout()">Logout</button>
          } @else {
            <a routerLink="/login">Login</a>
          }
        </nav>
      </div>
    </header>

    <main class="shell">
      @if (error) { <p class="error" role="alert">{{ error }}</p> }
      <router-outlet />
    </main>
  `
})
class App implements OnInit {
  readonly account = inject(Account);
  private router = inject(Router);
  signingOut = false;
  error = '';

  async ngOnInit() {
    try {
      await this.account.refresh();
    } catch (error) {
      this.error = errorText(error);
    }
  }

  async logout() {
    this.signingOut = true;
    this.error = '';

    try {
      await this.account.signOut();
      await this.router.navigate(['/']);
    } catch (error) {
      this.error = errorText(error);
    } finally {
      this.signingOut = false;
    }
  }
}

bootstrapApplication(App, {
  providers: [
    provideHttpClient(),
    provideRouter([
      { path: '', component: Board, pathMatch: 'full' },
      { path: 'login', component: AccountForm },
      { path: 'register', component: AccountForm, data: { registering: true } },
      { path: 'listings/new', component: ListingForm, canActivate: [requireLogin] },
      { path: 'listings/:id/edit', component: ListingForm, canActivate: [requireLogin] },
      { path: '**', redirectTo: '' }
    ])
  ]
}).catch(error => console.error(error));