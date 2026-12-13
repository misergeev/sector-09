const labField = id => document.querySelector('#lab-' + id);
const labDialog = document.querySelector('#lab');
const labBar = labField('bar');

export { labDialog, labBar, labField };
