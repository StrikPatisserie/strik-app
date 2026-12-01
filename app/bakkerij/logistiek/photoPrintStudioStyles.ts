// Screen-only styling: the calibrated centimetres, cut lines and A4 print
// margins remain controlled by the original print stylesheet.
export const photoPrintStudioStyles = `
@font-face { font-family: StrikStudio; src: url('/fonts/GothamLight.otf') format('opentype'); font-weight: 400; }
@font-face { font-family: StrikStudio; src: url('/fonts/Gotham%20Bold.otf') format('opentype'); font-weight: 800; }
@media screen {
  body { background: #edf1e9; color: #263b30; font-family: StrikStudio, Arial, sans-serif; }
  .screen-actions { padding: 22px 28px; background: #fffdf8; border-color: #d7dfd1; flex-wrap: wrap; gap: 18px; }
  .screen-actions h1 { font-size: 22px; line-height: 1.4; letter-spacing: -.5px; }
  .screen-actions .scale-note { max-width: 760px; font-size: 12px; line-height: 1.65; color: #6a7962; }
  .screen-actions .action-buttons { gap: 9px; }
  .screen-actions button { min-height: 44px; padding: 12px 20px; border-radius: 24px; background: #263b30; font-family: inherit; }
  .screen-actions #confirm-print { background: #c3d3bc; color: #263b30; }
  .screen-actions .secondary { border-color: #d7dfd1; color: #263b30; }
  .print-registration-note { font-size: 11px; line-height: 1.5; text-align: left; max-width: 260px; }
  main { max-width: 1160px; padding: 28px; }
  .sheet-header { padding: 0 2px 18px; margin-bottom: 20px; border-color: #d4dfcc; flex-wrap: wrap; gap: 8px; color: #6a7962; }
  .sheet-header h1 { font-size: 14px; } .sheet-header p { font-size: 11px; }
  .round-grid, .round-grid.diagonal { display: grid; width: 100%; gap: 22px; margin-top: 20px; height: auto !important; }
  .round-grid .round, .round-grid.diagonal .round { position: static; display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, .9fr); align-items: start; gap: 16px 30px; width: 100%; margin: 0; padding: 28px; border: 1px solid #dfe5da; border-radius: 28px; background: #fffdf8; box-shadow: 0 8px 24px #263b3008; }
  .round .photo-frame { grid-column: 1; grid-row: 1; width: min(100%, var(--item-size)); height: auto; aspect-ratio: 1; margin: auto; border: 1px dashed #90a587; }
  .round .label { grid-column: 1; grid-row: 2; padding: 0; margin: 0; text-align: center; font-size: 12px; line-height: 1.5; }
  .round .label strong { font-size: 15px; } .round .label small { color: #6a7962; font-size: 11px; }
  .round-grid.diagonal .label { max-width: none; }
  .round .photo-fit-control { grid-column: 2; grid-row: 1 / span 2; margin: 0; padding: 0; border: 0; border-radius: 0; background: transparent; font-size: 13px; }
  .photo-fit-control .editor-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 18px; }
  .editor-heading h2 { margin: 0; font-size: 17px; letter-spacing: -.4px; }
  .editor-heading span { padding: 6px 10px; border-radius: 20px; background: #eaf0e5; color: #52674a; font-size: 11px; white-space: nowrap; }
  .photo-fit-control label { margin: 16px 0 9px; font-size: 12px; font-weight: 800; }
  .photo-fit-control select { appearance: auto; margin-top: 9px; min-height: 48px; padding: 12px; border: 1px solid #cedbc7; border-radius: 14px; color: #263b30; background: #f1f5ee; font: 800 12px StrikStudio, Arial, sans-serif; }
  .photo-fit-control p { color: #71816a; line-height: 1.65; font-size: 11px; }
  .photo-fit-control .fill-controls { margin-top: 12px; padding: 2px 14px 14px; border-radius: 16px; background: #f0f3eb; }
  .photo-fit-control output { padding: 4px 8px; border-radius: 8px; background: #eaf0e5; color: #52674a; margin-top: -3px; }
  .photo-fit-control input[type='range'] { appearance: none; height: 7px; border-radius: 6px; background: #dce5d6; margin: 18px 0 22px; cursor: pointer; }
  .photo-fit-control input[type='range']::-webkit-slider-thumb { appearance: none; height: 23px; width: 23px; border: 3px solid white; border-radius: 50%; background: #708e63; box-shadow: 0 1px 5px #263b3033; }
  .photo-fit-control input[type='range']::-moz-range-thumb { height: 17px; width: 17px; border: 3px solid white; border-radius: 50%; background: #708e63; }
  .photo-fit-control input[type='color'] { width: 42px; height: 32px; border: 1px solid #cedbc7; border-radius: 8px; padding: 2px; background: white; cursor: pointer; }
  .photo-fit-control button { border-radius: 20px; padding: 10px 15px; min-height: 38px; border-color: #d7dfd1; background: #fffdf8; color: #52674a; font: 800 11px StrikStudio, Arial, sans-serif; }
  .photo-fit-control button:hover { background: #eaf0e5; }
  .photo-fit-control .crop-warning { padding: 11px 13px; border-radius: 12px; background: #f1f4ec; }
  :is(button, select, input):focus-visible { outline: 3px solid #a27a8e; outline-offset: 3px; }
  .square-group { padding: 20px; margin-bottom: 20px; background: white; border-radius: 22px; border: 1px solid #dfe5da; overflow-x: auto; }
  .square-group-label { height: auto; font-size: 12px; margin-bottom: 14px; } .square-group-label strong { font-size: 14px; }
}
@media screen and (max-width: 760px) {
  main { padding: 14px; }
  .screen-actions { padding: 18px; } .screen-actions h1 { font-size: 18px; }
  .round-grid .round, .round-grid.diagonal .round { grid-template-columns: minmax(0, 1fr); padding: 20px; gap: 18px; }
  .round .photo-fit-control { grid-column: 1; grid-row: 3; border-top: 1px solid #dfe5da; padding-top: 20px; }
  .print-registration-note { flex-basis: 100%; max-width: none; }
}
`;
