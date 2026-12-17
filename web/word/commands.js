// Knapperne i Words bånd. Fejl vises i en lille dialog, fordi båndet ikke har et sted at skrive dem.
'use strict';

// Viser en besked og kalder done, når brugeren lukker den.
function showMessage(text, done) {
  const url = new URL('message.html', location.href);
  url.searchParams.set('m', text);
  Office.context.ui.displayDialogAsync(url.href, { height: 22, width: 32, displayInIframe: true }, r => {
    if (r.status !== Office.AsyncResultStatus.Succeeded) return done();
    const dialog = r.value;
    dialog.addEventHandler(Office.EventType.DialogMessageReceived, () => { dialog.close(); done(); });
    dialog.addEventHandler(Office.EventType.DialogEventReceived, done); // lukket med krydset
  });
}

function command(action) {
  return event => {
    const done = () => event.completed();
    action().then(done, err => showMessage(WM.message(err), done));
  };
}

Office.onReady(() => {
  Office.actions.associate('omCalc', command(WM.calc));
  Office.actions.associate('omSolve', command(WM.solve));
  Office.actions.associate('omPlot', command(WM.plot));
  Office.actions.associate('omDefine', command(WM.define));
});
