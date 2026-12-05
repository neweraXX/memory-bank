import formsCases from "../data/libraries/forms/cases.json" with { type: "json" };
import formsPeople from "../data/libraries/forms/people.json" with { type: "json" };
import formsSamples from "../data/libraries/forms/samples.json" with { type: "json" };
import formsIndex from "../data/libraries/forms/index.json" with { type: "json" };
import formsPrecomputed from "../data/libraries/forms/precomputed.json" with { type: "json" };
import itCases from "../data/libraries/it/cases.json" with { type: "json" };
import itPeople from "../data/libraries/it/people.json" with { type: "json" };
import itSamples from "../data/libraries/it/samples.json" with { type: "json" };
import itIndex from "../data/libraries/it/index.json" with { type: "json" };
import itPrecomputed from "../data/libraries/it/precomputed.json" with { type: "json" };
import supportCases from "../data/libraries/support/cases.json" with { type: "json" };
import supportPeople from "../data/libraries/support/people.json" with { type: "json" };
import supportSamples from "../data/libraries/support/samples.json" with { type: "json" };
import supportIndex from "../data/libraries/support/index.json" with { type: "json" };
import supportPrecomputed from "../data/libraries/support/precomputed.json" with { type: "json" };

export const LIBRARY_DATA = {
  forms: { cases: formsCases, people: formsPeople, samples: formsSamples, index: formsIndex, precomputed: formsPrecomputed },
  it: { cases: itCases, people: itPeople, samples: itSamples, index: itIndex, precomputed: itPrecomputed },
  support: { cases: supportCases, people: supportPeople, samples: supportSamples, index: supportIndex, precomputed: supportPrecomputed },
};
