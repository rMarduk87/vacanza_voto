import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';


export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'Campiondaggio 2027 - Home'
  },
  {
    path: 'campionato',
    loadComponent: () =>
      import('./pages/campionato/campionato.component').then(m => m.CampionatoComponent),
    title: 'Campiondaggio 2027 - Campionato'
  },
  {
    path: '**',
    redirectTo: '',
    pathMatch: 'full'
  }
];