import { PlacesField, PrivacyPolicyField } from '@/components/forms/fields/choice-fields'
import { InputField, MessageField, SelectField } from '@/components/forms/fields/fields'
import { RoomsField } from '@/components/forms/fields/rooms-field'
import { createFormHook, getFormHookHelpers } from '@tanstack/react-form'

const { fieldComponent } = getFormHookHelpers()

/** The forms' hook, whose `form.Field` render props expose these fields, typed against the field's value. */
export const { useAppForm } = createFormHook({
  fieldComponents: {
    InputField: fieldComponent.loose()({ component: InputField, replaceProperty: 'field' }),
    MessageField: fieldComponent.loose()({ component: MessageField, replaceProperty: 'field' }),
    PlacesField: fieldComponent.loose()({ component: PlacesField, replaceProperty: 'field' }),
    PrivacyPolicyField: fieldComponent.loose()({
      component: PrivacyPolicyField,
      replaceProperty: 'field'
    }),
    RoomsField: fieldComponent.loose()({ component: RoomsField, replaceProperty: 'field' }),
    SelectField: fieldComponent.loose()({ component: SelectField, replaceProperty: 'field' })
  },
  formComponents: {}
})
