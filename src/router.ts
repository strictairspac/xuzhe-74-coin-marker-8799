import { createRouter, createWebHistory } from 'vue-router'
import Deadline from './pages/Deadline.vue'
import Readings from './pages/Readings.vue'
import PlateWork from './pages/PlateWork.vue'
import CaptionArchive from './pages/CaptionArchive.vue'
import { deskRoutes } from './desk/config'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: deskRoutes[0], component: Deadline },
    { path: deskRoutes[1], component: Readings },
    { path: deskRoutes[2], component: PlateWork },
    { path: deskRoutes[3], component: CaptionArchive },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
