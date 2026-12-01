/**
 * HUD 图标：Remix Icon（BoardUI 同款图标集），按需内联打包，零网络请求。
 * 键名沿用旧名，模板无需改动；新图标在此登记，否则显示空白。
 */
import { registerIconLibrary } from '@shoelace-style/shoelace/dist/utilities/icon-library.js';
import ri_add_line from '../../node_modules/remixicon/icons/System/add-line.svg?raw';
import ri_alarm_warning_fill from '../../node_modules/remixicon/icons/System/alarm-warning-fill.svg?raw';
import ri_arrow_right_up_line from '../../node_modules/remixicon/icons/Arrows/arrow-right-up-line.svg?raw';
import ri_bar_chart_box_line from '../../node_modules/remixicon/icons/Business/bar-chart-box-line.svg?raw';
import ri_broadcast_line from '../../node_modules/remixicon/icons/Media/broadcast-line.svg?raw';
import ri_building_line from '../../node_modules/remixicon/icons/Buildings/building-line.svg?raw';
import ri_close_line from '../../node_modules/remixicon/icons/System/close-line.svg?raw';
import ri_compass_3_line from '../../node_modules/remixicon/icons/Map/compass-3-line.svg?raw';
import ri_dashboard_line from '../../node_modules/remixicon/icons/System/dashboard-line.svg?raw';
import ri_drop_line from '../../node_modules/remixicon/icons/Design/drop-line.svg?raw';
import ri_eye_line from '../../node_modules/remixicon/icons/System/eye-line.svg?raw';
import ri_focus_3_line from '../../node_modules/remixicon/icons/Design/focus-3-line.svg?raw';
import ri_fullscreen_exit_line from '../../node_modules/remixicon/icons/Media/fullscreen-exit-line.svg?raw';
import ri_fullscreen_line from '../../node_modules/remixicon/icons/Media/fullscreen-line.svg?raw';
import ri_home_5_line from '../../node_modules/remixicon/icons/Buildings/home-5-line.svg?raw';
import ri_loop_right_line from '../../node_modules/remixicon/icons/System/loop-right-line.svg?raw';
import ri_map_pin_2_line from '../../node_modules/remixicon/icons/Map/map-pin-2-line.svg?raw';
import ri_map_pin_line from '../../node_modules/remixicon/icons/Map/map-pin-line.svg?raw';
import ri_moon_clear_line from '../../node_modules/remixicon/icons/Weather/moon-clear-line.svg?raw';
import ri_notification_3_line from '../../node_modules/remixicon/icons/Media/notification-3-line.svg?raw';
import ri_play_fill from '../../node_modules/remixicon/icons/Media/play-fill.svg?raw';
import ri_radar_line from '../../node_modules/remixicon/icons/Device/radar-line.svg?raw';
import ri_record_circle_line from '../../node_modules/remixicon/icons/Media/record-circle-line.svg?raw';
import ri_route_line from '../../node_modules/remixicon/icons/Map/route-line.svg?raw';
import ri_search_line from '../../node_modules/remixicon/icons/System/search-line.svg?raw';
import ri_shape_line from '../../node_modules/remixicon/icons/Design/shape-line.svg?raw';
import ri_shield_check_line from '../../node_modules/remixicon/icons/System/shield-check-line.svg?raw';
import ri_stack_line from '../../node_modules/remixicon/icons/Business/stack-line.svg?raw';
import ri_stop_fill from '../../node_modules/remixicon/icons/Media/stop-fill.svg?raw';
import ri_subtract_line from '../../node_modules/remixicon/icons/System/subtract-line.svg?raw';
import ri_sun_cloudy_line from '../../node_modules/remixicon/icons/Weather/sun-cloudy-line.svg?raw';
import ri_sun_line from '../../node_modules/remixicon/icons/Weather/sun-line.svg?raw';
import ri_webcam_fill from '../../node_modules/remixicon/icons/Media/webcam-fill.svg?raw';
import ri_webcam_line from '../../node_modules/remixicon/icons/Media/webcam-line.svg?raw';
import ri_windy_line from '../../node_modules/remixicon/icons/Weather/windy-line.svg?raw';

const ICONS = {
  'bar-chart-line': ri_bar_chart_box_line,
  'grid-1x2': ri_dashboard_line,
  'camera-video': ri_webcam_line,
  'camera-video-fill': ri_webcam_fill,
  'airplane': ri_route_line,
  'arrow-repeat': ri_loop_right_line,
  'layers': ri_stack_line,
  'eye': ri_eye_line,
  'plus-lg': ri_add_line,
  'dash-lg': ri_subtract_line,
  'compass': ri_compass_3_line,
  'arrows-fullscreen': ri_fullscreen_line,
  'fullscreen-exit': ri_fullscreen_exit_line,
  'moon-stars': ri_moon_clear_line,
  'sun': ri_sun_line,
  'search': ri_search_line,
  'bell': ri_notification_3_line,
  'x-lg': ri_close_line,
  'geo-alt': ri_map_pin_line,
  'wind': ri_windy_line,
  'droplet': ri_drop_line,
  'arrow-up-right': ri_arrow_right_up_line,
  'play-fill': ri_play_fill,
  'stop-fill': ri_stop_fill,
  'crosshair': ri_focus_3_line,
  'building': ri_building_line,
  'bounding-box': ri_shape_line,
  'cone-striped': ri_radar_line,
  'record-circle': ri_record_circle_line,
  'house': ri_home_5_line,
  'broadcast-pin': ri_broadcast_line,
  'shield-check': ri_shield_check_line,
  'exclamation-triangle-fill': ri_alarm_warning_fill,
  'cloud-sun': ri_sun_cloudy_line,
  'stack': ri_stack_line,
  'pin-map': ri_map_pin_2_line,
};

// 也可直接用 Remix 原名（ri-xxx-line）
for (const [k, v] of Object.entries({
  'add-line': ri_add_line,
  'alarm-warning-fill': ri_alarm_warning_fill,
  'arrow-right-up-line': ri_arrow_right_up_line,
  'bar-chart-box-line': ri_bar_chart_box_line,
  'broadcast-line': ri_broadcast_line,
  'building-line': ri_building_line,
  'close-line': ri_close_line,
  'compass-3-line': ri_compass_3_line,
  'dashboard-line': ri_dashboard_line,
  'drop-line': ri_drop_line,
  'eye-line': ri_eye_line,
  'focus-3-line': ri_focus_3_line,
  'fullscreen-exit-line': ri_fullscreen_exit_line,
  'fullscreen-line': ri_fullscreen_line,
  'home-5-line': ri_home_5_line,
  'loop-right-line': ri_loop_right_line,
  'map-pin-2-line': ri_map_pin_2_line,
  'map-pin-line': ri_map_pin_line,
  'moon-clear-line': ri_moon_clear_line,
  'notification-3-line': ri_notification_3_line,
  'play-fill': ri_play_fill,
  'radar-line': ri_radar_line,
  'record-circle-line': ri_record_circle_line,
  'route-line': ri_route_line,
  'search-line': ri_search_line,
  'shape-line': ri_shape_line,
  'shield-check-line': ri_shield_check_line,
  'stack-line': ri_stack_line,
  'stop-fill': ri_stop_fill,
  'subtract-line': ri_subtract_line,
  'sun-cloudy-line': ri_sun_cloudy_line,
  'sun-line': ri_sun_line,
  'webcam-fill': ri_webcam_fill,
  'webcam-line': ri_webcam_line,
  'windy-line': ri_windy_line,
})) ICONS[`ri-${k}`] = v;

export function registerHudIcons() {
  registerIconLibrary('default', {
    resolver: (name) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ICONS[name] || '')}`,
    mutator: (svg) => svg.setAttribute('fill', 'currentColor'),
  });
}
