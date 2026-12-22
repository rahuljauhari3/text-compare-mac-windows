const { compare } = require("./engine");
onmessage = ({ data }) => {
  try {
    postMessage(compare(...data));
  } catch (e) {
    postMessage({ error: e.message });
  }
};
