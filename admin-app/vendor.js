import { createClient } from '@supabase/supabase-js';
import Chart from 'chart.js/auto';
import html2canvas from 'html2canvas';
import '@fortawesome/fontawesome-free/css/fontawesome.min.css';
import '@fortawesome/fontawesome-free/css/solid.min.css';
import './fonts.css';

Object.assign(window, { supabase: { createClient }, Chart, html2canvas });
