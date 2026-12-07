import { PlacesField, PrivacyPolicyField } from '@/components/forms/fields/choice-fields'
import { InputField, MessageField, SelectField } from '@/components/forms/fields/fields'
import { RoomsField } from '@/components/forms/fields/rooms-field'
import { createFormHook, getFormHookHelpers } from '@tanstack/react-form'

const { fieldComponent } = getFormHookHelpers()

/** The forms' hook, whose `form.Field` render props expose these fields, typed against the field's value. */
export const { useAppForm } = createFormHook({
  fieldComponents: {
    InputField: fieldComponent.loose(InputField, 'field'),
    MessageField: fieldComponent.loose(MessageField, 'field'),
    PlacesField: fieldComponent.loose(PlacesField, 'field'),
    PrivacyPolicyField: fieldComponent.loose(PrivacyPolicyField, 'field'),
    RoomsField: fieldComponent.loose(RoomsField, 'field'),
    SelectField: fieldComponent.loose(SelectField, 'field')
  },
  formComponents: {}
})
